// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
mod mcp_server;
mod rig_agent;

use db::{Database, ProjectRecord};
use mcp_server::{JsonRpcRequest, JsonRpcResponse, RustMcpServer};
use reqwest::Url;
use rig_agent::{RigAgentResponse, RigManager};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::HashSet;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::State;

struct AppState {
    app_dir: PathBuf,
    db: Mutex<Option<Database>>,
    mcp: Mutex<RustMcpServer>,
    rig: Mutex<RigManager>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OllamaModelDto {
    pub name: String,
    pub size: u64,
    #[serde(rename = "modifiedAt")]
    pub modified_at: String,
    pub family: String,
    #[serde(rename = "parameterSize")]
    pub parameter_size: String,
    #[serde(rename = "quantizationLevel")]
    pub quantization_level: String,
    pub format: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OllamaQueryResponseDto {
    pub endpoint: String,
    pub models: Vec<OllamaModelDto>,
    pub source: String,
    #[serde(rename = "usedFallbackHost")]
    pub used_fallback_host: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OllamaGenerateResponseDto {
    pub model: String,
    pub text: String,
    #[serde(rename = "totalDurationMs")]
    pub total_duration_ms: Option<u64>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FetchedWebPageDto {
    pub url: String,
    #[serde(rename = "finalUrl")]
    pub final_url: String,
    pub title: String,
    pub text: String,
    #[serde(rename = "charCount")]
    pub char_count: usize,
    #[serde(rename = "fetchedAt")]
    pub fetched_at: String,
    #[serde(rename = "crawledUrls")]
    pub crawled_urls: Vec<String>,
    #[serde(rename = "pagesCrawled")]
    pub pages_crawled: usize,
}

fn utc_now_rfc3339() -> String {
    let total_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let days = (total_secs / 86_400) as i64;
    let secs_of_day = total_secs % 86_400;
    let hour = secs_of_day / 3_600;
    let minute = (secs_of_day % 3_600) / 60;
    let second = secs_of_day % 60;

    // Howard Hinnant's civil_from_days algorithm (days since 1970-01-01)
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };

    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z",
        year, m, d, hour, minute, second
    )
}

fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((input.len() + 2) / 3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as usize;
        let b1 = if chunk.len() > 1 { chunk[1] as usize } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as usize } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[(n >> 18) & 0x3f] as char);
        out.push(TABLE[(n >> 12) & 0x3f] as char);
        out.push(if chunk.len() > 1 { TABLE[(n >> 6) & 0x3f] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[n & 0x3f] as char } else { '=' });
    }
    out
}

fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    fn val(b: u8) -> Option<u32> {
        match b {
            b'A'..=b'Z' => Some((b - b'A') as u32),
            b'a'..=b'z' => Some((b - b'a' + 26) as u32),
            b'0'..=b'9' => Some((b - b'0' + 52) as u32),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let clean: Vec<u8> = input.bytes().filter(|b| !b.is_ascii_whitespace()).collect();
    if clean.len() % 4 != 0 {
        return Err("Invalid base64 SQLite payload length.".into());
    }
    let mut out = Vec::with_capacity((clean.len() / 4) * 3);
    for chunk in clean.chunks(4) {
        let v0 = val(chunk[0]).ok_or_else(|| "Invalid base64 character.".to_string())?;
        let v1 = val(chunk[1]).ok_or_else(|| "Invalid base64 character.".to_string())?;
        let pad2 = chunk[2] == b'=';
        let pad3 = chunk[3] == b'=';
        let v2 = if pad2 { 0 } else { val(chunk[2]).ok_or_else(|| "Invalid base64 character.".to_string())? };
        let v3 = if pad3 { 0 } else { val(chunk[3]).ok_or_else(|| "Invalid base64 character.".to_string())? };
        let n = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
        out.push(((n >> 16) & 0xff) as u8);
        if !pad2 {
            out.push(((n >> 8) & 0xff) as u8);
        }
        if !pad3 {
            out.push((n & 0xff) as u8);
        }
    }
    Ok(out)
}

fn is_blocked_metadata_host(host: &str) -> bool {
    let lower = host.trim_matches(|c| c == '[' || c == ']').to_lowercase();
    if matches!(lower.as_str(), "metadata.google.internal" | "metadata.goog" | "instance-data") {
        return true;
    }
    if lower.starts_with("169.254.")
        || lower.starts_with("::ffff:169.254.")
        || lower.starts_with("::ffff:a9fe:")
        || lower.starts_with("fe80:")
    {
        return true;
    }
    if let Ok(ip) = lower.parse::<IpAddr>() {
        match ip {
            IpAddr::V4(v4) => {
                if v4.is_link_local() {
                    return true;
                }
            }
            IpAddr::V6(v6) => {
                if let Some(v4) = v6.to_ipv4_mapped() {
                    if v4.is_link_local() {
                        return true;
                    }
                }
                let seg0 = v6.segments()[0];
                if (seg0 & 0xffc0) == 0xfe80 {
                    return true;
                }
            }
        }
    }
    false
}

fn is_blocked_public_ipv4(v4: Ipv4Addr) -> bool {
    let octets = v4.octets();
    let is_cgnat = octets[0] == 100 && (64..=127).contains(&octets[1]);
    v4.is_private()
        || v4.is_loopback()
        || v4.is_link_local()
        || v4.is_multicast()
        || v4.is_broadcast()
        || v4.is_unspecified()
        || octets[0] == 0
        || octets[0] >= 224
        || is_cgnat
}

fn is_blocked_public_ipv6(v6: Ipv6Addr) -> bool {
    if v6.is_loopback() || v6.is_unspecified() || v6.is_multicast() {
        return true;
    }
    if let Some(v4) = v6.to_ipv4_mapped() {
        return is_blocked_public_ipv4(v4);
    }
    let seg0 = v6.segments()[0];
    let is_ula = (seg0 & 0xfe00) == 0xfc00;
    let is_link_local = (seg0 & 0xffc0) == 0xfe80;
    is_ula || is_link_local
}

fn is_blocked_public_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_blocked_public_ipv4(v4),
        IpAddr::V6(v6) => is_blocked_public_ipv6(v6),
    }
}

async fn validate_public_http_url(raw_url: &str) -> Result<Url, String> {
    let parsed = Url::parse(raw_url.trim())
        .map_err(|_| "Enter a valid website URL starting with https:// or http://.".to_string())?;
    if parsed.scheme() != "https" && parsed.scheme() != "http" {
        return Err("Only http:// and https:// website URLs are supported.".into());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("URLs containing embedded credentials are not allowed.".into());
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "Enter a valid website URL with a hostname.".to_string())?
        .trim_matches(|c| c == '[' || c == ']')
        .to_lowercase();
    if host.is_empty()
        || matches!(
            host.as_str(),
            "localhost" | "metadata.google.internal" | "metadata.goog" | "instance-data"
        )
        || host.ends_with(".localhost")
        || host.ends_with(".local")
    {
        return Err("Private, loopback, and local network addresses are not permitted.".into());
    }
    if let Ok(ip) = host.parse::<IpAddr>() {
        if is_blocked_public_ip(ip) {
            return Err("Private, loopback, and local IP addresses are not permitted.".into());
        }
        return Ok(parsed);
    }
    let port = parsed.port_or_known_default().unwrap_or(80);
    let addrs = tokio::net::lookup_host((host.as_str(), port))
        .await
        .map_err(|_| format!("Could not resolve host \"{}\".", host))?;
    let mut found = false;
    for addr in addrs {
        found = true;
        if is_blocked_public_ip(addr.ip()) {
            return Err("Target host resolves to a restricted private or local network address.".into());
        }
    }
    if !found {
        return Err(format!("Could not resolve host \"{}\".", host));
    }
    Ok(parsed)
}

fn decode_basic_entities(input: &str) -> String {
    input
        .replace("&nbsp;", " ")
        .replace("&NBSP;", " ")
        .replace("&amp;", "&")
        .replace("&AMP;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
}

fn extract_tag_between(lower_html: &str, raw_html: &str, tag: &str) -> String {
    let open = format!("<{}", tag);
    let close = format!("</{}>", tag);
    if let Some(start_idx) = lower_html.find(&open) {
        if let Some(gt_rel) = lower_html[start_idx..].find('>') {
            let content_start = start_idx + gt_rel + 1;
            if let Some(end_rel) = lower_html[content_start..].find(&close) {
                let raw_inner = &raw_html[content_start..content_start + end_rel];
                return decode_basic_entities(raw_inner)
                    .split_whitespace()
                    .collect::<Vec<_>>()
                    .join(" ");
            }
        }
    }
    String::new()
}

fn extract_readable_text_from_html(raw_body: &str, content_type: &str) -> (String, String) {
    if !content_type.contains("html") {
        let cleaned: String = raw_body
            .replace("\r\n", "\n")
            .trim()
            .chars()
            .take(18_000)
            .collect();
        return (String::new(), cleaned);
    }

    let lower = raw_body.to_lowercase();
    let title: String = extract_tag_between(&lower, raw_body, "title")
        .chars()
        .take(180)
        .collect();

    let mut text = String::with_capacity(raw_body.len().min(32_000));
    let bytes = raw_body.as_bytes();
    let lower_bytes = lower.as_bytes();
    let mut i = 0usize;
    let mut skip_depth = 0usize;
    let mut skip_end_tag: Option<&'static [u8]> = None;

    while i < bytes.len() {
        if let Some(end_tag) = skip_end_tag {
            if i + end_tag.len() <= lower_bytes.len() && &lower_bytes[i..i + end_tag.len()] == end_tag {
                skip_depth = skip_depth.saturating_sub(1);
                if skip_depth == 0 {
                    skip_end_tag = None;
                }
                i += end_tag.len();
                continue;
            }
            i += 1;
            continue;
        }

        if bytes[i] == b'<' {
            // HTML comment <!-- ... -->
            if raw_body[i..].starts_with("<!--") {
                if let Some(end_comment) = raw_body[i + 4..].find("-->") {
                    i += 4 + end_comment + 3;
                    continue;
                }
            }
            // Check ignored containers
            let slice_lower = &lower[i..lower.len().min(i + 16)];
            let matched_skip: Option<(&'static str, &'static [u8])> = if slice_lower.starts_with("<script") {
                Some(("<script", b"</script>"))
            } else if slice_lower.starts_with("<style") {
                Some(("<style", b"</style>"))
            } else if slice_lower.starts_with("<noscript") {
                Some(("<noscript", b"</noscript>"))
            } else if slice_lower.starts_with("<svg") {
                Some(("<svg", b"</svg>"))
            } else if slice_lower.starts_with("<nav") {
                Some(("<nav", b"</nav>"))
            } else if slice_lower.starts_with("<footer") {
                Some(("<footer", b"</footer>"))
            } else {
                None
            };
            if let Some((_, end_bytes)) = matched_skip {
                skip_depth = 1;
                skip_end_tag = Some(end_bytes);
                if let Some(close_gt) = raw_body[i..].find('>') {
                    i += close_gt + 1;
                } else {
                    break;
                }
                continue;
            }

            if slice_lower.starts_with("<br")
                || slice_lower.starts_with("</p")
                || slice_lower.starts_with("</div")
                || slice_lower.starts_with("</li")
                || slice_lower.starts_with("</h")
                || slice_lower.starts_with("</section")
                || slice_lower.starts_with("</article")
                || slice_lower.starts_with("</tr")
            {
                text.push('\n');
            } else if slice_lower.starts_with("<li") {
                text.push_str("\n- ");
            } else if slice_lower.starts_with("<h1")
                || slice_lower.starts_with("<h2")
                || slice_lower.starts_with("<h3")
            {
                text.push_str("\n\n## ");
            } else {
                text.push(' ');
            }

            if let Some(close_gt) = raw_body[i..].find('>') {
                i += close_gt + 1;
            } else {
                break;
            }
            continue;
        }

        if let Some(ch) = raw_body[i..].chars().next() {
            text.push(ch);
            i += ch.len_utf8();
        } else {
            break;
        }
    }

    let decoded = decode_basic_entities(&text);
    let mut normalized_lines = Vec::new();
    let mut prev_blank = false;
    for raw_line in decoded.lines() {
        let cleaned_line = raw_line.split_whitespace().collect::<Vec<_>>().join(" ");
        if cleaned_line.is_empty() {
            if !prev_blank {
                normalized_lines.push(String::new());
            }
            prev_blank = true;
        } else {
            normalized_lines.push(cleaned_line);
            prev_blank = false;
        }
    }
    let final_text: String = normalized_lines.join("\n").trim().chars().take(18_000).collect();
    (title, final_text)
}

fn extract_same_origin_links(raw_html: &str, base_url: &Url, max_links: usize) -> Vec<String> {
    let mut seen = HashSet::new();
    let base_clean = base_url.as_str().split('#').next().unwrap_or(base_url.as_str()).to_string();
    seen.insert(base_clean);
    let mut links = Vec::new();
    let lower = raw_html.to_lowercase();
    let mut idx = 0usize;

    while links.len() < max_links {
        let Some(pos) = lower[idx..].find("href=") else {
            break;
        };
        let mut cursor = idx + pos + 5;
        while cursor < raw_html.len() && raw_html.as_bytes()[cursor].is_ascii_whitespace() {
            cursor += 1;
        }
        if cursor >= raw_html.len() {
            break;
        }
        let quote = raw_html.as_bytes()[cursor];
        let href_slice = if quote == b'"' || quote == b'\'' {
            let start = cursor + 1;
            let Some(end_rel) = raw_html[start..].find(quote as char) else {
                break;
            };
            idx = start + end_rel + 1;
            &raw_html[start..start + end_rel]
        } else {
            let end_rel = raw_html[cursor..]
                .find(|c: char| c.is_whitespace() || c == '>')
                .unwrap_or(raw_html.len() - cursor);
            idx = cursor + end_rel;
            &raw_html[cursor..cursor + end_rel]
        };

        let raw_href = decode_basic_entities(href_slice.trim());
        if raw_href.is_empty()
            || raw_href.starts_with('#')
            || raw_href.starts_with("mailto:")
            || raw_href.starts_with("javascript:")
        {
            continue;
        }

        if let Ok(mut candidate) = base_url.join(&raw_href) {
            if candidate.scheme() != "http" && candidate.scheme() != "https" {
                continue;
            }
            if candidate.origin() != base_url.origin() {
                continue;
            }
            candidate.set_fragment(None);
            let path_lower = candidate.path().to_lowercase();
            if [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".ico", ".pdf", ".zip", ".css", ".js", ".json", ".xml"]
                .iter()
                .any(|ext| path_lower.ends_with(ext))
            {
                continue;
            }
            if ["login", "logout", "signin", "signup", "special:", "action=edit", "veaction="]
                .iter()
                .any(|skip| path_lower.contains(skip) || candidate.query().unwrap_or("").to_lowercase().contains(skip))
            {
                continue;
            }
            let normalized = candidate.to_string();
            if seen.insert(normalized.clone()) {
                links.push(normalized);
            }
        }
    }
    links
}

struct SingleNativePage {
    final_url: String,
    title: String,
    text: String,
    raw_html: String,
}

async fn fetch_single_public_page_native(client: &reqwest::Client, raw_url: &str) -> Result<SingleNativePage, String> {
    let mut current_url = validate_public_http_url(raw_url).await?;

    for hop in 0..=3 {
        let resp = client
            .get(current_url.as_str())
            .header("User-Agent", "PlanTerra/0.1 (Desktop Reference Fetcher)")
            .header("Accept", "text/html,application/xhtml+xml,text/plain,text/markdown;q=0.9,*/*;q=0.1")
            .send()
            .await
            .map_err(|e| format!("Could not reach website: {}", e))?;

        let status = resp.status();
        if status.is_redirection() {
            if hop >= 3 {
                return Err("Too many redirects while fetching the website.".into());
            }
            let loc = resp
                .headers()
                .get(reqwest::header::LOCATION)
                .and_then(|v| v.to_str().ok())
                .ok_or_else(|| "Redirect response missing location header.".to_string())?;
            let next_url = current_url
                .join(loc)
                .map_err(|_| "Invalid redirect target URL.".to_string())?;
            current_url = validate_public_http_url(next_url.as_str()).await?;
            continue;
        }

        if !status.is_success() {
            return Err(format!(
                "Website responded with HTTP {}. You can paste the article text manually instead.",
                status.as_u16()
            ));
        }

        let content_type = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("text/html")
            .to_lowercase();

        if !content_type.is_empty()
            && !content_type.contains("text/html")
            && !content_type.contains("text/plain")
            && !content_type.contains("text/markdown")
            && !content_type.contains("application/xhtml+xml")
        {
            return Err(format!(
                "Unsupported content type ({}). Fetch supports web pages and plain text/markdown.",
                content_type.split(';').next().unwrap_or("binary")
            ));
        }

        let bytes = resp
            .bytes()
            .await
            .map_err(|e| format!("Failed reading website response: {}", e))?;
        let bounded = &bytes[..bytes.len().min(1_500_000)];
        let raw_body = String::from_utf8_lossy(bounded).to_string();
        let (title, text) = extract_readable_text_from_html(&raw_body, &content_type);

        if text.chars().count() < 20 {
            return Err("Could not extract readable text from that page (it may require JavaScript). Paste the text manually instead.".into());
        }

        let final_title = if title.is_empty() {
            current_url.host_str().unwrap_or("Web Reference").to_string()
        } else {
            title
        };

        return Ok(SingleNativePage {
            final_url: current_url.to_string(),
            title: final_title,
            text,
            raw_html: if content_type.contains("html") { raw_body } else { String::new() },
        });
    }

    Err("Unable to fetch the requested website.".into())
}

#[tauri::command]
async fn fetch_web_url_native(url: String, max_pages: Option<u32>) -> Result<FetchedWebPageDto, String> {
    let limit = max_pages.unwrap_or(1).clamp(1, 5) as usize;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(12))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let root = fetch_single_public_page_native(&client, &url).await?;
    let mut crawled_urls = vec![root.final_url.clone()];
    let mut combined = format!("# Source Page 1: {}\nURL: {}\n\n{}", root.title, root.final_url, root.text);

    if limit > 1 && !root.raw_html.is_empty() {
        let start = Instant::now();
        if let Ok(root_parsed) = Url::parse(&root.final_url) {
            let candidates = extract_same_origin_links(&root.raw_html, &root_parsed, (limit - 1) * 3);
            for link in candidates {
                if crawled_urls.len() >= limit || combined.len() >= 24_000 || start.elapsed().as_secs() > 16 {
                    break;
                }
                if let Ok(sub) = fetch_single_public_page_native(&client, &link).await {
                    if crawled_urls.contains(&sub.final_url) {
                        continue;
                    }
                    let budget = 24_000usize.saturating_sub(combined.len());
                    if budget < 300 {
                        break;
                    }
                    let snippet: String = sub.text.chars().take(budget).collect();
                    crawled_urls.push(sub.final_url.clone());
                    combined.push_str(&format!(
                        "\n\n---\n# Source Page {}: {}\nURL: {}\n\n{}",
                        crawled_urls.len(),
                        sub.title,
                        sub.final_url,
                        snippet
                    ));
                }
            }
        }
    }

    let bounded_text: String = combined.chars().take(24_000).collect();
    let char_count = bounded_text.chars().count();
    let pages_crawled = crawled_urls.len();

    Ok(FetchedWebPageDto {
        url: url.trim().to_string(),
        final_url: root.final_url,
        title: root.title,
        text: bounded_text,
        char_count,
        fetched_at: utc_now_rfc3339(),
        crawled_urls,
        pages_crawled,
    })
}

fn validate_and_normalize_ollama_url(raw: &str) -> Result<String, String> {
    let mut trimmed = raw.trim().to_string();
    if trimmed.is_empty() || trimmed.chars().any(|c| c.is_whitespace()) {
        return Err("Enter a valid http:// or https:// Ollama endpoint.".into());
    }
    if !trimmed.contains("://") {
        trimmed = format!("http://{}", trimmed);
    }
    let mut parsed = Url::parse(&trimmed)
        .map_err(|_| "Enter a valid http:// or https:// Ollama endpoint.".to_string())?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("Only http:// and https:// Ollama endpoints are allowed.".into());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Credentials in the Ollama endpoint URL are not allowed.".into());
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "Ollama endpoint must include a valid host.".to_string())?;
    if is_blocked_metadata_host(host) {
        return Err("Link-local and cloud metadata addresses are blocked.".into());
    }
    if host == "0.0.0.0" {
        let _ = parsed.set_host(Some("localhost"));
    }

    let mut path = parsed.path().trim_end_matches('/').to_string();
    for suffix in ["/api/tags", "/api/generate", "/api/chat", "/api/version", "/api/ps", "/v1/models", "/api", "/v1"] {
        if path.to_lowercase().ends_with(suffix) {
            let new_len = path.len() - suffix.len();
            path.truncate(new_len);
            path = path.trim_end_matches('/').to_string();
            break;
        }
    }

    let origin = parsed.origin().ascii_serialization();
    Ok(format!("{}{}", origin, path))
}

fn loopback_counterpart(endpoint: &str) -> Option<String> {
    let mut parsed = Url::parse(endpoint).ok()?;
    let host = parsed.host_str()?.to_lowercase();
    if host == "localhost" {
        parsed.set_host(Some("127.0.0.1")).ok()?;
    } else if host == "127.0.0.1" {
        parsed.set_host(Some("localhost")).ok()?;
    } else {
        return None;
    }
    let path = parsed.path().trim_end_matches('/');
    Some(format!("{}{}", parsed.origin().ascii_serialization(), path))
}

async fn query_ollama_single(client: &reqwest::Client, base_url: &str) -> Result<(Vec<OllamaModelDto>, &'static str), String> {
    let tags_url = format!("{}/api/tags", base_url);
    let resp = client
        .get(&tags_url)
        .send()
        .await
        .map_err(|e| format!("Could not reach {}: {}", base_url, e))?;

    let status = resp.status();
    if status.as_u16() == 404 || status.as_u16() == 405 {
        let v1_url = format!("{}/v1/models", base_url);
        let v1_resp = client
            .get(&v1_url)
            .send()
            .await
            .map_err(|e| format!("Could not reach {}: {}", v1_url, e))?;
        if !v1_resp.status().is_success() {
            return Err(format!(
                "Endpoint returned HTTP {} on /api/tags and HTTP {} on /v1/models.",
                status.as_u16(),
                v1_resp.status().as_u16()
            ));
        }
        let body: serde_json::Value = v1_resp
            .json()
            .await
            .map_err(|_| format!("Unexpected JSON response from {}/v1/models.", base_url))?;
        let data = body
            .get("data")
            .and_then(|v| v.as_array())
            .ok_or_else(|| format!("Unexpected response from {}/v1/models.", base_url))?;
        let mut models: Vec<OllamaModelDto> = data
            .iter()
            .take(200)
            .filter_map(|item| {
                let id = item.get("id").and_then(|v| v.as_str())?.trim().to_string();
                if id.is_empty() {
                    return None;
                }
                let owner = item.get("owned_by").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                Some(OllamaModelDto {
                    name: id,
                    size: 0,
                    modified_at: String::new(),
                    family: owner,
                    parameter_size: String::new(),
                    quantization_level: String::new(),
                    format: String::new(),
                })
            })
            .collect();
        models.sort_by(|a, b| a.name.cmp(&b.name));
        return Ok((models, "openai"));
    }

    if !status.is_success() {
        return Err(format!("Ollama returned HTTP {} from /api/tags.", status.as_u16()));
    }

    let body: serde_json::Value = resp
        .json()
        .await
        .map_err(|_| format!("Unexpected JSON response from {}/api/tags.", base_url))?;
    let models_val = body.get("models").unwrap_or(&serde_json::Value::Null);
    if models_val.is_null() {
        return Ok((Vec::new(), "ollama"));
    }
    let arr = models_val
        .as_array()
        .ok_or_else(|| format!("Unexpected response from {}/api/tags.", base_url))?;

    let mut models: Vec<OllamaModelDto> = arr
        .iter()
        .take(200)
        .filter_map(|item| {
            let name = item
                .get("name")
                .and_then(|v| v.as_str())
                .filter(|s| !s.trim().is_empty())
                .or_else(|| item.get("model").and_then(|v| v.as_str()).filter(|s| !s.trim().is_empty()))?
                .trim()
                .to_string();
            let details = item.get("details");
            Some(OllamaModelDto {
                name,
                size: item.get("size").and_then(|v| v.as_u64()).unwrap_or(0),
                modified_at: item.get("modified_at").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                family: details.and_then(|d| d.get("family")).and_then(|v| v.as_str()).unwrap_or("").trim().to_string(),
                parameter_size: details.and_then(|d| d.get("parameter_size")).and_then(|v| v.as_str()).unwrap_or("").trim().to_string(),
                quantization_level: details.and_then(|d| d.get("quantization_level")).and_then(|v| v.as_str()).unwrap_or("").trim().to_string(),
                format: details.and_then(|d| d.get("format")).and_then(|v| v.as_str()).unwrap_or("").trim().to_string(),
            })
        })
        .collect();
    models.sort_by(|a, b| a.name.cmp(&b.name));
    Ok((models, "ollama"))
}

#[tauri::command]
async fn ollama_query_models(endpoint: String) -> Result<OllamaQueryResponseDto, String> {
    let normalized = validate_and_normalize_ollama_url(&endpoint)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    match query_ollama_single(&client, &normalized).await {
        Ok((models, source)) => Ok(OllamaQueryResponseDto {
            endpoint: normalized,
            models,
            source: source.to_string(),
            used_fallback_host: false,
        }),
        Err(first_err) => {
            if let Some(fallback) = loopback_counterpart(&normalized) {
                if let Ok((models, source)) = query_ollama_single(&client, &fallback).await {
                    return Ok(OllamaQueryResponseDto {
                        endpoint: fallback,
                        models,
                        source: source.to_string(),
                        used_fallback_host: true,
                    });
                }
            }
            Err(first_err)
        }
    }
}

#[tauri::command]
async fn ollama_generate(
    endpoint: String,
    model: String,
    prompt: String,
    system: Option<String>,
    images: Option<Vec<String>>,
) -> Result<OllamaGenerateResponseDto, String> {
    let normalized = validate_and_normalize_ollama_url(&endpoint)?;
    let clean_model = model.trim().to_string();
    if clean_model.is_empty() {
        return Err("Select or enter an Ollama model before running a prompt.".into());
    }
    let clean_prompt = prompt.trim().to_string();
    if clean_prompt.is_empty() {
        return Err("Enter a prompt to run.".into());
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(120))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let mut payload = json!({
        "model": clean_model,
        "prompt": clean_prompt,
        "stream": false
    });
    if let Some(sys) = system {
        let s = sys.trim();
        if !s.is_empty() {
            payload["system"] = json!(s);
        }
    }
    if let Some(imgs) = images {
        let cleaned: Vec<String> = imgs
            .into_iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .take(4)
            .collect();
        if !cleaned.is_empty() {
            payload["images"] = json!(cleaned);
        }
    }

    let url = format!("{}/api/generate", normalized);
    let resp = match client.post(&url).json(&payload).send().await {
        Ok(r) => r,
        Err(first_err) => {
            if let Some(fallback) = loopback_counterpart(&normalized) {
                let fb_url = format!("{}/api/generate", fallback);
                client
                    .post(&fb_url)
                    .json(&payload)
                    .send()
                    .await
                    .map_err(|_| format!("Could not reach Ollama at {}: {}", normalized, first_err))?
            } else {
                return Err(format!("Could not reach Ollama at {}: {}", normalized, first_err));
            }
        }
    };

    let status = resp.status();
    let body: serde_json::Value = resp
        .json()
        .await
        .map_err(|_| format!("Unexpected JSON response from {}/api/generate.", normalized))?;

    if !status.is_success() {
        let msg = body
            .get("error")
            .and_then(|v| v.as_str())
            .filter(|s| !s.trim().is_empty())
            .map(|s| s.trim().to_string())
            .unwrap_or_else(|| format!("Ollama returned HTTP {}.", status.as_u16()));
        return Err(msg);
    }

    let text = body
        .get("response")
        .and_then(|v| v.as_str())
        .ok_or_else(|| format!("Unexpected response from {}/api/generate.", normalized))?
        .trim()
        .to_string();

    Ok(OllamaGenerateResponseDto {
        model: body
            .get("model")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or(&clean_model)
            .to_string(),
        text: if text.is_empty() { "Completed without text output.".into() } else { text },
        total_duration_ms: body
            .get("total_duration")
            .and_then(|v| v.as_u64())
            .map(|ns| ns / 1_000_000),
    })
}

#[tauri::command]
fn save_sqlite_blob_native(base64_data: String, state: State<'_, AppState>) -> Result<String, String> {
    let bytes = decode_base64(&base64_data)?;
    let _ = std::fs::create_dir_all(&state.app_dir);
    let target = state.app_dir.join("planterra.sqlite");
    let tmp = state.app_dir.join("planterra.sqlite.tmp");
    std::fs::write(&tmp, &bytes).map_err(|e| format!("Failed writing SQLite snapshot: {}", e))?;
    std::fs::rename(&tmp, &target).map_err(|e| format!("Failed finalizing SQLite snapshot: {}", e))?;
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
fn load_sqlite_blob_native(state: State<'_, AppState>) -> Result<Option<String>, String> {
    let target = state.app_dir.join("planterra.sqlite");
    if !target.exists() {
        return Ok(None);
    }
    let bytes = std::fs::read(&target).map_err(|e| format!("Failed reading SQLite file: {}", e))?;
    if bytes.is_empty() {
        return Ok(None);
    }
    Ok(Some(encode_base64(&bytes)))
}

#[tauri::command]
fn save_project_native(project: ProjectRecord, state: State<'_, AppState>) -> Result<String, String> {
    let db_guard = state.db.lock().map_err(|e| e.to_string())?;
    if let Some(ref db) = *db_guard {
        db.save_project(&project).map_err(|e| e.to_string())?;
        Ok("Project saved to native rusqlite database".into())
    } else {
        Err("Database not initialized".into())
    }
}

#[tauri::command]
fn load_projects_native(state: State<'_, AppState>) -> Result<Vec<ProjectRecord>, String> {
    let db_guard = state.db.lock().map_err(|e| e.to_string())?;
    if let Some(ref db) = *db_guard {
        db.load_projects().map_err(|e| e.to_string())
    } else {
        Err("Database not initialized".into())
    }
}

#[tauri::command]
fn delete_project_native(id: String, state: State<'_, AppState>) -> Result<String, String> {
    let db_guard = state.db.lock().map_err(|e| e.to_string())?;
    if let Some(ref db) = *db_guard {
        db.delete_project(&id).map_err(|e| e.to_string())?;
        Ok("Project removed from native database".into())
    } else {
        Err("Database not initialized".into())
    }
}

#[tauri::command]
fn call_rust_mcp(request: JsonRpcRequest, state: State<'_, AppState>) -> Result<JsonRpcResponse, String> {
    let db_stats = {
        let db_guard = state.db.lock().map_err(|e| e.to_string())?;
        db_guard.as_ref().and_then(|db| db.table_counts().ok())
    };
    let mcp_guard = state.mcp.lock().map_err(|e| e.to_string())?;
    Ok(mcp_guard.handle_request(request, db_stats))
}

#[tauri::command]
async fn call_rig_agent(
    preamble: String,
    prompt: String,
    state: State<'_, AppState>,
) -> Result<RigAgentResponse, String> {
    let rig_manager = {
        let rig = state.rig.lock().map_err(|e| e.to_string())?;
        rig.clone()
    };
    rig_manager
        .prompt_gemini(&preamble, &prompt)
        .await
        .map_err(|e| e.to_string())
}

fn main() {
    let app_dir = dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("planterra");
    let _ = std::fs::create_dir_all(&app_dir);
    let db_path = app_dir.join("planterra_native.sqlite");

    let db_instance = Database::new(db_path).ok();

    tauri::Builder::default()
        .manage(AppState {
            app_dir,
            db: Mutex::new(db_instance),
            mcp: Mutex::new(RustMcpServer::new()),
            rig: Mutex::new(RigManager::new()),
        })
        .invoke_handler(tauri::generate_handler![
            save_sqlite_blob_native,
            load_sqlite_blob_native,
            fetch_web_url_native,
            save_project_native,
            load_projects_native,
            delete_project_native,
            call_rust_mcp,
            call_rig_agent,
            ollama_query_models,
            ollama_generate
        ])
        .run(tauri::generate_context!())
        .expect("error while running PlanTerra Tauri application");
}
