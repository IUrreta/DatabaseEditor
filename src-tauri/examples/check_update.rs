use tauri_plugin_updater::UpdaterExt;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port: u16 = std::env::args().nth(1).ok_or("Run npm test")?.parse()?;
    let mut context = tauri::generate_context!();
    let version = context.package_info().version.clone();
    context.package_info_mut().version = "0.0.0".parse()?;
    let config = context.config_mut();
    config.app.windows.clear();
    let updater = config.plugins.0.get_mut("updater").unwrap();
    updater["endpoints"] = serde_json::json!([format!("http://127.0.0.1:{port}/latest.json")]);
    updater["dangerousInsecureTransportProtocol"] = serde_json::json!(true);

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .build(context)?;
    let updater = app.updater()?;
    tauri::async_runtime::block_on(async {
        let update = updater.check().await?.ok_or("No update detected")?;
        assert_eq!(update.version, version.to_string());
        println!(
            "Detected {} -> {}",
            app.package_info().version,
            update.version
        );
        let bytes = update.download(|_, _| {}, || {}).await?;
        println!("Verified {} bytes. No installation performed.", bytes.len());
        Ok(())
    })
}
