use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SerialPortInfoDto {
    pub port_name: String,
    pub port_type: String,
    pub description: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GcodeStreamResult {
    pub lines_sent: usize,
    pub bytes_sent: usize,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliOpenedFileDto {
    pub path: String,
    pub filename: String,
    pub content_base64_or_utf8: String,
}

fn sanitize_project_folder_name(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('_');
    if trimmed.is_empty() {
        "Cortizo_Zakazka".to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn install_panic_hook() {
    std::panic::set_hook(Box::new(|info| {
        let log_path = std::env::temp_dir().join("cortizo_cad_crash.log");
        let location = info
            .location()
            .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
            .unwrap_or_else(|| "unknown".to_string());
        let payload = info
            .payload()
            .downcast_ref::<&str>()
            .copied()
            .or_else(|| info.payload().downcast_ref::<String>().map(String::as_str))
            .unwrap_or("Neznámá panic výjimka");
        let entry = format!(
            "[Cortizo CAD Native Panic] @ {location} -> {payload}\n"
        );
        let _ = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&log_path)
            .and_then(|mut f| f.write_all(entry.as_bytes()));
    }));
}

fn validate_safe_path(raw_path: &str) -> Result<PathBuf, String> {
    let trimmed = raw_path.trim();
    if trimmed.is_empty() {
        return Err("Cesta k souboru nesmí být prázdná.".to_string());
    }
    let path = PathBuf::from(trimmed);
    for comp in path.components() {
        if matches!(comp, std::path::Component::ParentDir) {
            return Err("Nepovolený průchod nadřazenou složkou (..) v cestě k souboru.".to_string());
        }
    }
    Ok(path)
}

#[tauri::command]
pub async fn save_native_cad_file(path: String, data: Vec<u8>) -> Result<String, String> {
    let target = validate_safe_path(&path)?;
    if let Some(parent) = target.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Nelze vytvořit cílovou složku: {e}"))?;
        }
    }
    fs::write(&target, &data).map_err(|e| format!("Chyba zápisu souboru '{path}': {e}"))?;
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn generate_order_package(
    folder_path: String,
    project_name: String,
    bom_csv: String,
    dxf_data: String,
    stl_bytes: Vec<u8>,
) -> Result<String, String> {
    let safe_root = validate_safe_path(&folder_path)?;
    let safe_name = sanitize_project_folder_name(&project_name);
    let package_dir = safe_root.join(format!("Zakazka_{safe_name}"));
    fs::create_dir_all(&package_dir)
        .map_err(|e| format!("Nelze vytvořit složku zakázky: {e}"))?;

    // Split optional embedded IZOS glass order block if delimited
    let (bom_only, izos_spec) = match bom_csv.split_once("# --- IZOS GLASS SPECIFICATION ---") {
        Some((left, right)) => (left.trim(), right.trim()),
        None => (
            bom_csv.trim(),
            "Viz přiložený kusovník profilů a skel IZOS.",
        ),
    };

    let bom_path = package_dir.join(format!("{safe_name}_Cortizo_BOM.csv"));
    let izos_path = package_dir.join(format!("{safe_name}_IZOS_Sklo_Objednavka.txt"));
    let dxf_path = package_dir.join(format!("{safe_name}_Vykresy.dxf"));
    let stl_path = package_dir.join(format!("{safe_name}_Model3D.stl"));

    fs::write(&bom_path, bom_only.as_bytes())
        .map_err(|e| format!("Chyba zápisu BOM CSV: {e}"))?;
    fs::write(&izos_path, izos_spec.as_bytes())
        .map_err(|e| format!("Chyba zápisu IZOS specifikace: {e}"))?;
    fs::write(&dxf_path, dxf_data.as_bytes())
        .map_err(|e| format!("Chyba zápisu DXF výkresu: {e}"))?;
    fs::write(&stl_path, &stl_bytes)
        .map_err(|e| format!("Chyba zápisu 3D STL modelu: {e}"))?;

    Ok(package_dir.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn list_serial_ports() -> Result<Vec<SerialPortInfoDto>, String> {
    let ports = serialport::available_ports()
        .map_err(|e| format!("Nelze načíst USB/COM sériové porty: {e}"))?;

    let mut result = Vec::with_capacity(ports.len());
    for p in ports {
        let (port_type, description) = match p.port_type {
            serialport::SerialPortType::UsbPort(info) => (
                "USB".to_string(),
                info.product
                    .or(info.manufacturer)
                    .unwrap_or_else(|| format!("VID:{:04X} PID:{:04X}", info.vid, info.pid)),
            ),
            serialport::SerialPortType::BluetoothPort => {
                ("Bluetooth".to_string(), "Bezdrátový sériový port".to_string())
            }
            serialport::SerialPortType::PciPort => {
                ("PCI".to_string(), "Interní řadič RS-232".to_string())
            }
            serialport::SerialPortType::Unknown => {
                ("Neznámý".to_string(), "Obecný COM port".to_string())
            }
        };
        result.push(SerialPortInfoDto {
            port_name: p.port_name,
            port_type,
            description,
        });
    }
    Ok(result)
}

#[tauri::command]
pub async fn stream_gcode_to_cnc(
    port_name: String,
    baud_rate: u32,
    gcode: String,
) -> Result<GcodeStreamResult, String> {
    tokio::task::spawn_blocking(move || -> Result<GcodeStreamResult, String> {
        let mut port = serialport::new(&port_name, baud_rate)
            .timeout(Duration::from_millis(2000))
            .open()
            .map_err(|e| format!("Nelze otevřít port '{port_name}' ({baud_rate} bd): {e}"))?;

        let read_handle = port
            .try_clone()
            .map_err(|e| format!("Chyba klonování sériového portu: {e}"))?;
        let mut reader = BufReader::new(read_handle);

        // Allow GRBL/Marlin controller bootloader reset settle
        std::thread::sleep(Duration::from_millis(250));

        let mut lines_sent = 0usize;
        let mut bytes_sent = 0usize;

        for raw_line in gcode.lines() {
            let trimmed = raw_line.trim();
            if trimmed.is_empty() {
                continue;
            }
            let payload = format!("{trimmed}\n");
            port.write_all(payload.as_bytes())
                .map_err(|e| format!("Chyba odeslání řádku '{trimmed}': {e}"))?;
            port.flush()
                .map_err(|e| format!("Chyba flush sériového bufferu: {e}"))?;

            lines_sent += 1;
            bytes_sent += payload.len();

            // Non-blocking / short-timeout acknowledgment read when firmware responds with "ok"
            let mut ack = String::new();
            let _ = reader.read_line(&mut ack);
            if ack.to_ascii_lowercase().contains("error") {
                return Err(format!("Řadič stroje vrátil chybu na řádku '{trimmed}': {}", ack.trim()));
            }
        }

        Ok(GcodeStreamResult {
            lines_sent,
            bytes_sent,
        })
    })
    .await
    .map_err(|e| format!("Interní chyba sériového vlákna: {e}"))?
}

#[tauri::command]
pub fn handle_cli_file_open() -> Result<Option<CliOpenedFileDto>, String> {
    for arg in std::env::args().skip(1) {
        if arg.starts_with('-') {
            continue;
        }
        let path = PathBuf::from(&arg);
        if !path.exists() {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if matches!(ext.as_str(), "fcad" | "json" | "step" | "stp") {
            let content = fs::read_to_string(&path)
                .map_err(|e| format!("Nelze načíst asociovaný soubor '{arg}': {e}"))?;
            let filename = path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or(&arg)
                .to_string();
            return Ok(Some(CliOpenedFileDto {
                path: path.to_string_lossy().to_string(),
                filename,
                content_base64_or_utf8: content,
            }));
        }
    }
    Ok(None)
}
