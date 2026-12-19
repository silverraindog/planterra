use crate::db::DatabaseStats;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Debug, Serialize, Deserialize)]
pub struct JsonRpcRequest {
    pub jsonrpc: String,
    pub id: Option<Value>,
    pub method: String,
    pub params: Option<Value>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct JsonRpcResponse {
    pub jsonrpc: String,
    pub id: Option<Value>,
    pub result: Option<Value>,
    pub error: Option<JsonRpcError>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct JsonRpcError {
    pub code: i32,
    pub message: String,
}

pub struct RustMcpServer {
    name: String,
    version: String,
}

struct ReferenceEntry {
    title: &'static str,
    url: &'static str,
    snippet: &'static str,
    keywords: &'static [&'static str],
}

const REFERENCE_CATALOG: &[ReferenceEntry] = &[
    ReferenceEntry {
        title: "RHS Horticultural Advisory",
        url: "https://www.rhs.org.uk/advice",
        snippet: "Practical planting windows, pruning calendars, pest diagnostics, and soil preparation guidance.",
        keywords: &["garden", "plant", "soil", "seed", "compost", "greenhouse", "prune", "veg", "horticulture"],
    },
    ReferenceEntry {
        title: "Fine Homebuilding Structural Guides",
        url: "https://www.finehomebuilding.com",
        snippet: "Framing tolerances, exterior weatherproofing, flashing details, and timber span guidance.",
        keywords: &["timber", "wood", "shed", "deck", "pergola", "framing", "roof", "carpentry", "foundation"],
    },
    ReferenceEntry {
        title: "U.S. DOE Renewable Energy Resources",
        url: "https://www.energy.gov/eere/solar",
        snippet: "Photovoltaic array sizing, inverter safety, battery storage thermal management, and efficiency baselines.",
        keywords: &["solar", "pv", "battery", "inverter", "energy", "electric", "off-grid", "microgrid"],
    },
    ReferenceEntry {
        title: "Wildlife Trusts Pond & Aquatic Guidance",
        url: "https://www.wildlifetrusts.org/actions/how-build-pond",
        snippet: "Liner selection, shelf depth profiles, oxygenator planting, and seasonal water quality care.",
        keywords: &["pond", "water", "liner", "pump", "filter", "rainwater", "greywater", "aquatic", "fish"],
    },
    ReferenceEntry {
        title: "International Code Council Reference",
        url: "https://codes.iccsafe.org",
        snippet: "Building safety, electrical clearance, drainage slope, and outdoor structure setback baselines.",
        keywords: &["code", "permit", "safety", "load", "concrete", "drainage", "electrical", "inspection"],
    },
];

fn is_southern_hemisphere(timezone: &str, hemisphere_hint: &str) -> bool {
    let h = hemisphere_hint.trim().to_lowercase();
    if h == "southern" || h == "south" {
        return true;
    }
    if h == "northern" || h == "north" {
        return false;
    }
    let tz = timezone.to_lowercase();
    const SOUTHERN_MARKERS: &[&str] = &[
        "africa/johannesburg",
        "africa/cape_town",
        "africa/windhoek",
        "africa/maputo",
        "africa/gaborone",
        "africa/harare",
        "australia/",
        "pacific/auckland",
        "pacific/chatham",
        "america/sao_paulo",
        "america/buenos_aires",
        "america/argentina/",
        "america/santiago",
        "america/montevideo",
    ];
    SOUTHERN_MARKERS.iter().any(|m| tz.contains(m))
}

fn build_seasonal_schedule(timezone: &str, hemisphere_hint: &str) -> Value {
    let southern = is_southern_hemisphere(timezone, hemisphere_hint);
    let hemisphere = if southern { "Southern" } else { "Northern" };

    let seasons = if southern {
        json!([
            { "season": "Spring", "months": "Sep – Nov", "focus": "Site prep, structural framing, soil conditioning, and early planting before summer heat." },
            { "season": "Summer", "months": "Dec – Feb", "focus": "Primary build/harvest window, irrigation checks, UV sealant protection, and high-heat early starts." },
            { "season": "Autumn", "months": "Mar – May", "focus": "Weatherproofing, coating touch-ups, gutter clearing, and cool-season maintenance." },
            { "season": "Winter", "months": "Jun – Aug", "focus": "Frost/rain protection, indoor workshop prep, fastener torque checks, and planning next phase." }
        ])
    } else {
        json!([
            { "season": "Spring", "months": "Mar – May", "focus": "Site prep, foundation leveling, timber inspection, and early-season commissioning." },
            { "season": "Summer", "months": "Jun – Aug", "focus": "Primary exterior assembly, coating/curing windows, solar/irrigation optimization." },
            { "season": "Autumn", "months": "Sep – Nov", "focus": "Weatherproofing, drainage clearing, line draining prep, and final exterior sealing." },
            { "season": "Winter", "months": "Dec – Feb", "focus": "Freeze protection, snow-load checks, indoor fabrication, and BOM procurement." }
        ])
    };

    json!({
        "content": [{
            "type": "text",
            "text": format!("Computed localized 4-season schedule for {} hemisphere ({}).", hemisphere, timezone)
        }],
        "hemisphere": hemisphere,
        "timezone": timezone,
        "seasons": seasons
    })
}

fn run_catalog_search(query: &str, category: &str) -> Value {
    let combined = format!("{} {}", query, category).to_lowercase();
    let tokens: Vec<&str> = combined
        .split(|c: char| !c.is_alphanumeric())
        .filter(|t| t.len() >= 2)
        .collect();

    let mut scored: Vec<(usize, &ReferenceEntry)> = REFERENCE_CATALOG
        .iter()
        .map(|entry| {
            let hits = entry
                .keywords
                .iter()
                .filter(|kw| tokens.iter().any(|tok| kw.contains(tok) || tok.contains(*kw)))
                .count();
            (hits, entry)
        })
        .collect();

    scored.sort_by(|a, b| b.0.cmp(&a.0));

    let matched: Vec<&ReferenceEntry> = {
        let relevant: Vec<&ReferenceEntry> = scored
            .iter()
            .filter(|(score, _)| *score > 0)
            .map(|(_, entry)| *entry)
            .take(4)
            .collect();
        if relevant.is_empty() {
            scored.iter().map(|(_, entry)| *entry).take(3).collect()
        } else {
            relevant
        }
    };

    let citations: Vec<Value> = matched
        .iter()
        .map(|entry| {
            json!({
                "title": entry.title,
                "url": entry.url,
                "snippet": entry.snippet,
                "sourceEngine": "PlanTerra Native Reference Catalog"
            })
        })
        .collect();

    json!({
        "content": [{
            "type": "text",
            "text": format!(
                "Matched {} authoritative reference(s) for \"{}\" from the offline native catalog.",
                citations.len(),
                if query.trim().is_empty() { "general engineering" } else { query.trim() }
            )
        }],
        "query": query,
        "category": category,
        "citations": citations
    })
}

impl RustMcpServer {
    pub fn new() -> Self {
        Self {
            name: "planterra-rust-mcp".to_string(),
            version: env!("CARGO_PKG_VERSION").to_string(),
        }
    }

    pub fn handle_request(&self, req: JsonRpcRequest, db_stats: Option<DatabaseStats>) -> JsonRpcResponse {
        let req_id = req.id.clone();

        match req.method.as_str() {
            "initialize" => JsonRpcResponse {
                jsonrpc: "2.0".to_string(),
                id: req_id,
                result: Some(json!({
                    "protocolVersion": "2024-11-05",
                    "serverInfo": {
                        "name": self.name,
                        "version": self.version
                    },
                    "capabilities": {
                        "tools": { "listChanged": false },
                        "resources": { "subscribe": false, "listChanged": false }
                    }
                })),
                error: None,
            },

            "tools/list" => JsonRpcResponse {
                jsonrpc: "2.0".to_string(),
                id: req_id,
                result: Some(json!({
                    "tools": [
                        {
                            "name": "search_multi_engine",
                            "description": "Searches PlanTerra's offline engineering and horticulture reference catalog by query and category keywords",
                            "parameters": {
                                "type": "object",
                                "properties": {
                                    "query": { "type": "string" },
                                    "category": { "type": "string" }
                                },
                                "required": ["query"]
                            }
                        },
                        {
                            "name": "search_weather_forecast",
                            "description": "Indicates live meteorological lookup via Open-Meteo or hosted /api/mcp endpoint",
                            "parameters": {
                                "type": "object",
                                "properties": {
                                    "latitude": { "type": "number" },
                                    "longitude": { "type": "number" },
                                    "location": { "type": "string" },
                                    "projectCategory": { "type": "string" }
                                }
                            }
                        },
                        {
                            "name": "generate_seasonal_schedule",
                            "description": "Calculates hemisphere and timezone specific 4-season build and maintenance schedules",
                            "parameters": {
                                "type": "object",
                                "properties": {
                                    "timezone": { "type": "string" },
                                    "hemisphere": { "type": "string" }
                                },
                                "required": ["timezone"]
                            }
                        },
                        {
                            "name": "sync_sqlite_db",
                            "description": "Reports live native rusqlite database file size and row counts across all tables",
                            "parameters": {
                                "type": "object",
                                "properties": {
                                    "action": { "type": "string" }
                                },
                                "required": ["action"]
                            }
                        }
                    ]
                })),
                error: None,
            },

            "tools/call" => {
                let params = req.params.unwrap_or(Value::Null);
                let tool_name = params.get("name").and_then(|v| v.as_str()).unwrap_or("");
                let args = params.get("arguments").unwrap_or(&Value::Null);

                let result = match tool_name {
                    "search_multi_engine" => {
                        let query = args.get("query").and_then(|v| v.as_str()).unwrap_or("");
                        let category = args.get("category").and_then(|v| v.as_str()).unwrap_or("");
                        run_catalog_search(query, category)
                    }
                    "search_weather_forecast" => json!({
                        "content": [{
                            "type": "text",
                            "text": "Live 7-day weather forecasts are fetched directly from Open-Meteo by the frontend client when the hosted /api/mcp endpoint is unavailable."
                        }],
                        "requiresLiveWeatherFetch": true
                    }),
                    "generate_seasonal_schedule" => {
                        let timezone = args.get("timezone").and_then(|v| v.as_str()).unwrap_or("UTC");
                        let hemisphere = args.get("hemisphere").and_then(|v| v.as_str()).unwrap_or("");
                        build_seasonal_schedule(timezone, hemisphere)
                    }
                    "sync_sqlite_db" => {
                        let action = args.get("action").and_then(|v| v.as_str()).unwrap_or("status");
                        match db_stats {
                            Some(stats) => json!({
                                "content": [{
                                    "type": "text",
                                    "text": format!(
                                        "Native SQLite '{}' check complete: {} project(s), {} component(s), {} material(s), {} task(s), {} expense(s) ({} bytes).",
                                        action, stats.projects, stats.components, stats.materials, stats.maintenance_tasks, stats.expenses, stats.file_bytes
                                    )
                                }],
                                "action": action,
                                "stats": stats
                            }),
                            None => json!({
                                "content": [{
                                    "type": "text",
                                    "text": "Native rusqlite database is not initialized on this system."
                                }],
                                "error": "Database unavailable"
                            }),
                        }
                    }
                    _ => return JsonRpcResponse {
                        jsonrpc: "2.0".to_string(),
                        id: req_id,
                        result: None,
                        error: Some(JsonRpcError {
                            code: -32601,
                            message: format!("Tool '{}' not recognized by Rust MCP server", tool_name),
                        }),
                    },
                };

                JsonRpcResponse {
                    jsonrpc: "2.0".to_string(),
                    id: req_id,
                    result: Some(result),
                    error: None,
                }
            }

            _ => JsonRpcResponse {
                jsonrpc: "2.0".to_string(),
                id: req_id,
                result: None,
                error: Some(JsonRpcError {
                    code: -32601,
                    message: format!("Method '{}' not found", req.method),
                }),
            },
        }
    }
}
