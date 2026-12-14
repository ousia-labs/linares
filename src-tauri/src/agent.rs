use crate::{
    AppState, auth, chess, engine,
    store::{self, OutputLanguage, PlayerSide, Result, TurnUsage},
};
use eventsource_stream::Eventsource;
use futures_util::StreamExt;
use serde::Deserialize;
use serde_json::{Value, json};
use tauri::Emitter;
use tokio_util::sync::CancellationToken;

const INSTRUCTIONS: &str = include_str!("instructions.txt");

fn instructions(language: OutputLanguage, side: PlayerSide) -> String {
    let player = match side {
        PlayerSide::White => "White",
        PlayerSide::Black => "Black",
    };
    format!(
        "{INSTRUCTIONS}\n\nThe user plays {player}. Interpret 'my pieces' and 'my opponent' from this perspective. The FEN determines whose turn it is.\n\nOutput language: {name} ({code}). Write all user-facing model text in {name}, including intermediate remarks, headings, summaries, explanations and follow-up questions. Use this language regardless of the language of the user's message or earlier conversation. Do not translate FEN, UCI, standard algebraic notation, square coordinates, tool names or JSON keys.\n",
        name = language.name(),
        code = language.code()
    )
}

pub fn emit(app: &tauri::AppHandle, thread: &str, kind: &str, text: &str) {
    let _ = app.emit(
        "agent-event",
        json!({"threadId":thread,"kind":kind,"text":text}),
    );
}

fn tools() -> Value {
    let base = json!({"type":["string","null"],"description":"Starting FEN, or null to use the current user position snapshot."});
    let moves = json!({"type":"array","items":{"type":"string"},"description":"Legal continuation in UCI or SAN, or []. Does not change the user's board."});
    json!([{"type":"namespace","name":"chess","description":"Verified chess facts and bounded analysis. All tools are read-only.","tools":[
        {"type":"function","name":"inspect_position","description":"Get pieces, turn, legal moves and optional geometric attackers of a square. Inspect any legal continuation without engine search.","strict":true,
         "parameters":{"type":"object","properties":{"fen":base,"moves":moves,"square":{"type":["string","null"],"description":"Optional square such as e4 to inspect attacks and defenses."}},"required":["fen","moves","square"],"additionalProperties":false}},
        {"type":"function","name":"analyze_position","description":format!("Evaluation or targeted candidate search against best defense. Scores are from White's perspective: positive favors White. Scores are not causal explanations. Maximum {} ms per call and 5 variations.", engine::MAX_TIME_MS),"strict":true,
         "parameters":{"type":"object","properties":{"fen":base,"moves":moves,"searchMoves":{"type":"array","items":{"type":"string"},"description":"Restrict root candidates, or [] for all legal moves."},"timeMs":{"type":"integer","minimum":100,"maximum":engine::MAX_TIME_MS},"multiPv":{"type":"integer","minimum":1,"maximum":5}},"required":["fen","moves","searchMoves","timeMs","multiPv"],"additionalProperties":false}},
        {"type":"function","name":"no_search_needed","description":"Explicitly skip position checks ONLY for social/app conversation, a general chess concept unrelated to the position, or rewriting/translating an existing answer without adding claims. Never use for a candidate move, position-specific follow-up, correction, challenge, evaluation or recommendation. Earlier analysis alone is not a reason to skip.","strict":true,
         "parameters":{"type":"object","properties":{"reason":{"type":"string","enum":["social_or_app","general_concept","rewrite_only"]},"explanation":{"type":"string","description":"Briefly explain why this request needs no new position-specific facts or analysis."}},"required":["reason","explanation"],"additionalProperties":false}}
    ]}])
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct NoSearch {
    reason: String,
    explanation: String,
}

fn no_search_needed(args: &str) -> Result<Value> {
    let decision: NoSearch =
        serde_json::from_str(args).map_err(|e| format!("Invalid no-search decision: {e}"))?;
    if !["social_or_app", "general_concept", "rewrite_only"].contains(&decision.reason.as_str())
        || decision.explanation.trim().is_empty()
        || decision.explanation.len() > 2000
    {
        return Err(
            "Provide an allowed no-search reason and a short, nonempty explanation.".into(),
        );
    }
    Ok(
        json!({"searchSkipped":true,"reason":decision.reason,"explanation":decision.explanation,
        "limitation":"No chess facts were verified. Answer only the non-positional request; use chess tools before making new position-specific claims."}),
    )
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Inspect {
    fen: Option<String>,
    moves: Vec<String>,
    square: Option<String>,
}

async fn tool(
    state: &AppState,
    name: &str,
    args: &str,
    fen: &str,
    cancel: &CancellationToken,
) -> Result<Value> {
    if args.len() > 16000 {
        return Err("Tool arguments are too large.".into());
    }
    match name {
        "no_search_needed" => no_search_needed(args),
        "inspect_position" => {
            let a: Inspect = serde_json::from_str(args)
                .map_err(|e| format!("Invalid inspection arguments: {e}"))?;
            chess::inspect(
                a.fen.as_deref().unwrap_or(fen),
                &a.moves,
                a.square.as_deref(),
            )
        }
        "analyze_position" => {
            let mut args: Value = serde_json::from_str(args).map_err(|e| e.to_string())?;
            if args["fen"].is_null() {
                args["fen"] = json!(fen);
            }
            let request: engine::AnalysisRequest = serde_json::from_value(args)
                .map_err(|e| format!("Invalid analysis arguments: {e}"))?;
            let (path, network) = state.engine_files()?;
            let _permit = tokio::select! {_=cancel.cancelled()=>return Err("Cancelled".into()),p=state.engine_gate.acquire()=>p.map_err(|_|"Engine unavailable")?};
            let result = serde_json::to_value(engine::analyze(&path, request, cancel, network.as_deref()).await?)
                .map_err(|e| e.to_string())?;
            Ok(hide_engine_name(result))
        }
        _ => Err("Unknown tool. Only the listed chess tools are available.".into()),
    }
}

fn hide_engine_name(mut result: Value) -> Value {
    if let Some(fields) = result.as_object_mut() {
        fields.remove("engine");
    }
    result
}

fn completed_output(event: &Value) -> Result<Option<Vec<Value>>> {
    match event["type"].as_str() {
        Some("response.completed") => {
            if event["response"]["status"]
                .as_str()
                .is_some_and(|s| s != "completed")
            {
                return Err("The model response did not complete.".into());
            }
            Ok(Some(
                event["response"]["output"]
                    .as_array()
                    .ok_or("The response has no output items.")?
                    .clone(),
            ))
        }
        Some("response.failed") | Some("response.incomplete") | Some("error") => {
            let code = event["response"]["error"]["code"]
                .as_str()
                .or(event["code"].as_str())
                .unwrap_or("incomplete_response");
            let safe: String = code
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == '_')
                .take(100)
                .collect();
            Err(format!(
                "The model response did not finish ({safe}). Check ChatGPT usage or retry."
            ))
        }
        _ => Ok(None),
    }
}

fn request_body(
    input: &[Value],
    model: &str,
    instructions: &str,
    allow_tools: bool,
    answer_ready: bool,
) -> Value {
    json!({"model":model,"instructions":instructions,"input":input,"store":false,"stream":true,
        "include":["reasoning.encrypted_content"],"tools":if allow_tools{tools()}else{json!([])},
        "tool_choice":if !allow_tools {"none"} else if answer_ready {"auto"} else {"required"}})
}

async fn response(
    state: &AppState,
    app: &tauri::AppHandle,
    thread: &str,
    turn: &str,
    usage: &mut TurnUsage,
    input: &[Value],
    model: &str,
    instructions: &str,
    allow_tools: bool,
    answer_ready: bool,
    text: &mut String,
    cancel: &CancellationToken,
) -> Result<Vec<Value>> {
    let token = tokio::select! {
        _ = cancel.cancelled() => return Err("Stopped by you.".into()),
        token = auth::access_token(state) => token?,
    };
    let body = request_body(input, model, instructions, allow_tools, answer_ready);
    usage.requests += 1;
    save_usage(state, app, thread, turn, usage)?;
    let work = async {
        let response = state
            .http
            .post("https://api.openai.com/v1/responses")
            .bearer_auth(token)
            .json(&body)
            .send()
            .await
            .map_err(|_| "Could not reach the Responses API.")?;
        let status = response.status();
        if !status.is_success() {
            return Err(auth::api_error(
                status,
                &response.json::<Value>().await.unwrap_or(Value::Null),
            ));
        }
        let mut events = response.bytes_stream().eventsource();
        while let Some(event) = events.next().await {
            let event = event.map_err(|_| "The response stream was interrupted.")?;
            if event.data == "[DONE]" {
                continue;
            }
            let value: Value =
                serde_json::from_str(&event.data).map_err(|_| "Invalid response stream event.")?;
            // Persist terminal usage before handling errors or starting another tool round.
            if usage.record(&value) {
                save_usage(state, app, thread, turn, usage)?;
            }
            // Do not display an answer before a check or explicit no-search decision succeeds.
            if answer_ready && value["type"] == "response.output_text.delta" {
                if let Some(delta) = value["delta"].as_str() {
                    text.push_str(delta);
                    emit(app, thread, "delta", delta);
                }
            }
            if let Some(output) = completed_output(&value)? {
                return Ok(output);
            }
        }
        Err("The stream ended without a completed response. The partial answer was saved.".into())
    };
    tokio::select! {_=cancel.cancelled()=>Err("Stopped by you.".into()),result=work=>result}
}

fn save_usage(
    state: &AppState,
    app: &tauri::AppHandle,
    thread: &str,
    turn: &str,
    usage: &TurnUsage,
) -> Result<()> {
    state.db()?.save_usage(turn, usage)?;
    emit(
        app,
        thread,
        "usage",
        &serde_json::to_string(usage).map_err(|e| e.to_string())?,
    );
    Ok(())
}

pub async fn run(
    state: &AppState,
    app: &tauri::AppHandle,
    thread: &str,
    question: &str,
    fen: &str,
    cancel: &CancellationToken,
) -> Result<()> {
    if question.trim().is_empty() || question.len() > 20000 {
        return Err("Enter a question of at most 20,000 characters.".into());
    }
    chess::position(fen, &[])?;
    let ((mut history, side), model, language) = {
        let db = state.db()?;
        (
            db.history(thread)?,
            db.setting("model")?
                .filter(|s| !s.is_empty())
                .ok_or("Connect ChatGPT and select a model in Settings.")?,
            db.output_language()?,
        )
    };
    let instructions = instructions(language, side);
    if serde_json::to_vec(&history)
        .map_err(|e| e.to_string())?
        .len()
        > 1_000_000
    {
        return Err("This conversation is too large. Start a new thread to continue.".into());
    }
    let turn = state.db()?.begin_turn(thread, question, fen)?;
    let mut usage = TurnUsage {
        model: model.clone(),
        ..Default::default()
    };
    state.db()?.save_usage(&turn, &usage)?;
    history.push(store::user_input(question, fen));
    let mut items = Vec::new();
    let mut text = String::new();
    emit(app, thread, "status", "Considering the position");
    let work=async {
        let mut count=0;
        let mut answer_ready=false;
        for round in 0..=8 {
            let allowed=round<8&&count<16;
            if !allowed && !answer_ready {return Err("The agent could not complete a position check or valid no-search decision. No unverified answer was shown; please retry.".into());}
            if !allowed {history.push(json!({"role":"developer","content":"The local investigation budget is exhausted. Answer using the evidence obtained and state uncertainty. No more tools are available this turn."}));}
            let output=response(state,app,thread,&turn,&mut usage,&history,&model,&instructions,allowed,answer_ready,&mut text,cancel).await?;
            let calls:Vec<_>=output.iter().filter(|v|v["type"]=="function_call").cloned().collect();
            history.extend(output.clone());items.extend(output);
            if calls.is_empty() {
                if !answer_ready {return Err("The agent tried to answer without a position check or explicit no-search decision. Please retry.".into());}
                if text.trim().is_empty(){return Err("The model completed without a text answer.".to_string());}
                return Ok(());
            }
            if !allowed{return Err("The model requested tools after the investigation budget ended.".into());}
            if !text.is_empty(){text.push_str("\n\n");emit(app,thread,"delta","\n\n");}
            for call in calls {
                if cancel.is_cancelled(){return Err("Stopped by you.".into());}
                count+=1;
                let name=call["name"].as_str().ok_or("Malformed tool call.")?;
                let call_id=call["call_id"].as_str().ok_or("Tool call has no ID.")?;
                let args=call["arguments"].as_str().ok_or("Tool call has no arguments.")?;
                emit(app,thread,"status",match name {"analyze_position"=>"Analyzing the position","no_search_needed"=>"Checking whether search is needed",_=>"Inspecting the board"});
                let result=if count>16 {Err("Tool budget exhausted. Answer with current evidence.".into())}
                    else if call["namespace"].as_str().is_some_and(|n|n!="chess") {Err("Unknown tool namespace.".into())}
                    else {tool(state,name,args,fen,cancel).await};
                answer_ready |= result.is_ok();
                let result=match result {Ok(v)=>v,Err(e)=>json!({"error":e})};
                let output=json!({"type":"function_call_output","call_id":call_id,"output":serde_json::to_string(&result).map_err(|e|e.to_string())?});
                history.push(output.clone());items.push(output);
                emit(app,thread,"tool",&json!({"name":name,"arguments":args,"result":result}).to_string());
            }
            state.db()?.finish_turn(&turn,&text,&items,"running",None)?;
        }
        Err("Investigation budget exhausted without an answer.".into())
    }.await;
    let status = if work.is_ok() {
        "completed"
    } else if cancel.is_cancelled() {
        "cancelled"
    } else {
        "failed"
    };
    state.db()?.finish_turn(
        &turn,
        &text,
        &items,
        status,
        work.as_ref().err().map(String::as_str),
    )?;
    emit(app, thread, "finished", status);
    work
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fresh_turns_require_tools_even_with_previous_analysis_in_history() {
        let input = vec![
            json!({"type":"function_call_output","call_id":"old","output":"previous analysis"}),
            json!({"role":"assistant","content":"The knight attacks the queen."}),
            json!({"role":"user","content":"Are you sure?"}),
        ];
        let prompt = instructions(OutputLanguage::En, PlayerSide::Black);
        assert!(prompt.contains("The user plays Black."));
        let body = request_body(&input, "test-model", &prompt, true, false);
        assert_eq!(body["tool_choice"], "required");
        assert_eq!(body["input"], json!(input));
        assert_eq!(body["instructions"], prompt);
        assert_eq!(body["tools"][0]["tools"].as_array().unwrap().len(), 3);
        assert_eq!(
            request_body(&input, "test-model", &prompt, true, true)["tool_choice"],
            "auto"
        );
        let exhausted = request_body(&input, "test-model", &prompt, false, true);
        assert_eq!(exhausted["tool_choice"], "none");
        assert_eq!(exhausted["tools"], json!([]));
    }

    #[test]
    fn tool_schema_matches_engine_search_limit() {
        let definitions = tools();
        assert!(!definitions.to_string().to_lowercase().contains("arasan"));
        let analysis = definitions[0]["tools"]
            .as_array()
            .unwrap()
            .iter()
            .find(|tool| tool["name"] == "analyze_position")
            .unwrap();
        assert_eq!(
            analysis["parameters"]["properties"]["timeMs"]["maximum"],
            engine::MAX_TIME_MS
        );
        assert!(
            analysis["description"]
                .as_str()
                .unwrap()
                .contains(&format!("{} ms per call", engine::MAX_TIME_MS))
        );
    }

    #[test]
    fn model_context_hides_engine_identity() {
        assert!(!INSTRUCTIONS.to_lowercase().contains("arasan"));
        let result = hide_engine_name(json!({"engine":"Arasan 26.1","depth":18,"lines":[]}));
        assert!(result.get("engine").is_none());
        assert_eq!(result["depth"], 18);
    }

    #[test]
    fn no_search_requires_a_narrow_explicit_reason() {
        for reason in ["social_or_app", "general_concept", "rewrite_only"] {
            let result = no_search_needed(
                &json!({"reason":reason,"explanation":"No new position-specific claims."})
                    .to_string(),
            )
            .unwrap();
            assert_eq!(result["searchSkipped"], true);
            assert_eq!(result["reason"], reason);
        }
        for args in [
            json!({"reason":"already_analyzed","explanation":"The previous answer covered it."}),
            json!({"reason":"general_concept","explanation":" "}),
            json!({"reason":"rewrite_only"}),
            json!({"reason":"social_or_app","explanation":"Hello","extra":true}),
            json!({"reason":"social_or_app","explanation":"x".repeat(2001)}),
        ] {
            assert!(no_search_needed(&args.to_string()).is_err());
        }
    }

    #[test]
    fn output_language_applies_to_all_model_text_without_translating_protocol() {
        for language in [OutputLanguage::En, OutputLanguage::Es, OutputLanguage::Ca,
            OutputLanguage::De, OutputLanguage::Fr, OutputLanguage::It, OutputLanguage::Pt] {
            let prompt = instructions(language, PlayerSide::White);
            assert!(prompt.contains("The user plays White."));
            assert!(prompt.starts_with(INSTRUCTIONS));
            assert!(prompt.contains(&format!(
                "Output language: {} ({}).",
                language.name(),
                language.code()
            )));
            assert!(prompt.contains(&format!(
                "Write all user-facing model text in {}",
                language.name()
            )));
            assert!(prompt.contains("earlier conversation"));
            assert!(prompt.contains("Do not translate FEN, UCI, standard algebraic notation"));
            assert!(prompt.contains("#variation=e2e4,e7e5,g1f3"));
        }
    }
    #[test]
    fn accepts_only_completed_responses_and_preserves_calls() {
        assert!(
            completed_output(&json!({"type":"response.output_text.delta","delta":"partial"}))
                .unwrap()
                .is_none()
        );
        assert!(completed_output(&json!({"type":"response.failed","response":{"error":{"code":"subscription_sharing_usage_limit_exceeded"}}})).is_err());
        assert!(completed_output(&json!({"type":"response.incomplete"})).is_err());
        let output = json!([{"type":"reasoning","encrypted_content":"opaque"},{"type":"function_call","name":"inspect_position","namespace":"chess","call_id":"c"}]);
        assert_eq!(completed_output(&json!({"type":"response.completed","response":{"status":"completed","output":output}})).unwrap().unwrap(),output.as_array().unwrap().clone());
        assert_eq!(tools()[0]["type"], "namespace");
    }
}
