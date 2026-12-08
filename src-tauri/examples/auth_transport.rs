use std::{error::Error, time::Duration};

// Matches AppState's client; sends no credentials and prints no response bodies.
#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(180))
        .connect_timeout(Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::none())
        .build()?;
    let checks = [
        ("identity keys", client.get("https://auth.openai.com/.well-known/jwks.json")),
        ("token endpoint (invalid grant, no account)", client.post("https://auth.openai.com/api/accounts/oauth/token").form(&[("grant_type", "diagnostic")])),
    ];
    let mut failed = false;
    for (name, request) in checks {
        match request.send().await {
            Ok(response) => println!("{name}: HTTP {}", response.status()),
            Err(error) => {
                failed = true;
                let error = error.without_url();
                eprintln!("{name}: {error}");
                let mut source = error.source();
                while let Some(cause) = source {
                    eprintln!("  caused by: {cause}");
                    source = cause.source();
                }
            }
        }
    }
    if failed { return Err("Authentication endpoint transport failed".into()); }
    Ok(())
}
