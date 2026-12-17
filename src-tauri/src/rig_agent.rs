use anyhow::{anyhow, Result};
use rig_core::completion::CompletionRequest;
use rig_core::providers::gemini::Gemini;
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct RigAgentResponse {
    pub provider: String,
    pub model: String,
    pub output: String,
}

#[derive(Clone)]
pub struct RigManager {
    gemini_key: Option<String>,
}

impl RigManager {
    pub fn new() -> Self {
        let gemini_key = std::env::var("GEMINI_API_KEY").ok();
        Self { gemini_key }
    }

    /// Run a completion through Rig.rs (`rig-core`) using the Gemini provider
    pub async fn prompt_gemini(&self, preamble: &str, user_prompt: &str) -> Result<RigAgentResponse> {
        let model_name = "gemini-2.5-flash";

        // Initialize Gemini client via rig-core's default reqwest transport
        let client = match &self.gemini_key {
            Some(key) if !key.trim().is_empty() => Gemini::new(key.as_str()),
            _ => Gemini::from_env()?,
        };

        // Build the completion request directly (AgentBuilder lives outside rig-core 0.47)
        let mut request = CompletionRequest::new(user_prompt);
        if !preamble.trim().is_empty() {
            request = request.preamble(preamble);
        }

        // Start the Send + 'static completion future and drop local handles before awaiting
        let model = client.completion(model_name);
        let call = model.call(request);
        drop(model);
        drop(client);

        let response = call.await.map_err(|err| anyhow!("{err}"))?;

        Ok(RigAgentResponse {
            provider: "Google Gemini (via rig-core)".to_string(),
            model: model_name.to_string(),
            output: response.text(),
        })
    }
}
