use anyhow::Result;
use rig::providers::gemini::{self, Gemini};
use rig::prelude::*;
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

    /// Run an agent completion through Rig.rs using the Gemini provider
    pub async fn prompt_gemini(&self, preamble: &str, user_prompt: &str) -> Result<RigAgentResponse> {
        // Initialize Gemini client via Rig.rs provider module
        let client = match &self.gemini_key {
            Some(key) => Gemini::new(key),
            None => Gemini::from_env()?,
        };

        // Select the completion model
        let model = client.completion("gemini-2.5-flash");

        // Build the Rig Agent with custom preamble and system context
        let agent = AgentBuilder::new(model)
            .preamble(preamble)
            .build();

        // Prompt the agent
        let response = agent.prompt(user_prompt).await?;

        Ok(RigAgentResponse {
            provider: "Google Gemini (via rig-core)".to_string(),
            model: "gemini-2.5-flash".to_string(),
            output: response,
        })
    }
}
