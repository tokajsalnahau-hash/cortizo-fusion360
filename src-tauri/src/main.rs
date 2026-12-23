#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod cad_native;

fn main() {
    cad_native::install_panic_hook();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            cad_native::save_native_cad_file,
            cad_native::generate_order_package,
            cad_native::list_serial_ports,
            cad_native::stream_gcode_to_cnc,
            cad_native::handle_cli_file_open,
        ])
        .run(tauri::generate_context!())
        .expect("Chyba při spuštění Cortizo & IZOS CAD/CAM Studio");
}
