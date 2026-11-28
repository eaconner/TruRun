use std::{
    io::{Read, Seek, SeekFrom},
    sync::{mpsc, Arc},
    time::Duration,
};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
pub async fn save_pdf(
    window: tauri::WebviewWindow,
    filename: String,
    landscape: bool,
) -> Result<bool, String> {
    let Some(destination) = window
        .app_handle()
        .dialog()
        .file()
        .add_filter("PDF", &["pdf"])
        .set_file_name(&filename)
        .blocking_save_file()
    else {
        return Ok(false);
    };
    let destination = destination.into_path().map_err(|error| error.to_string())?;
    let temporary = Arc::new(
        tempfile::Builder::new()
            .suffix(".pdf")
            .tempfile()
            .map_err(|error| error.to_string())?
            .into_temp_path(),
    );
    let render_temporary = Arc::clone(&temporary);
    let (sender, receiver) = mpsc::channel();
    window
        .with_webview(move |webview| render_pdf(webview, render_temporary, landscape, sender))
        .map_err(|error| error.to_string())?;
    tauri::async_runtime::spawn_blocking(move || {
        receiver
            .recv_timeout(Duration::from_secs(120))
            .map_err(|error| format!("PDF generation did not complete: {error}"))??;
        let mut contents =
            std::fs::File::open(temporary.as_ref()).map_err(|error| error.to_string())?;
        let mut header = [0; 5];
        contents
            .read_exact(&mut header)
            .map_err(|error| error.to_string())?;
        if &header != b"%PDF-" {
            return Err("The generated file is not a PDF.".into());
        }
        contents
            .seek(SeekFrom::Start(0))
            .map_err(|error| error.to_string())?;
        let directory = destination
            .parent()
            .ok_or("The PDF destination has no parent directory.")?;
        let mut output =
            tempfile::NamedTempFile::new_in(directory).map_err(|error| error.to_string())?;
        std::io::copy(&mut contents, &mut output).map_err(|error| error.to_string())?;
        output
            .persist(destination)
            .map_err(|error| error.to_string())?;
        Ok(true)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg(target_os = "macos")]
mod macos {
    use super::*;
    use objc2::{
        define_class, msg_send,
        rc::Retained,
        runtime::{AnyObject, ProtocolObject},
        sel, AnyThread,
    };
    use objc2_app_kit::{
        NSPaperOrientation, NSPrintInfo, NSPrintJobSavingURL, NSPrintOperation, NSPrintSaveJob,
        NSWindow,
    };
    use objc2_foundation::{NSCopying, NSObject, NSSize, NSString, NSURL};
    use objc2_web_kit::WKWebView;

    struct Context {
        sender: mpsc::Sender<Result<(), String>>,
        delegate: Retained<PrintDelegate>,
        _temporary: Arc<tempfile::TempPath>,
    }

    define_class!(
        #[unsafe(super = NSObject)]
        #[ivars = ()]
        struct PrintDelegate;

        impl PrintDelegate {
            #[unsafe(method(printOperationDidRun:success:contextInfo:))]
            fn finished(&self, _operation: &NSPrintOperation, success: bool, context: *mut std::ffi::c_void) {
                let _keep_alive = unsafe { Retained::retain(self as *const Self as *mut Self) };
                let context = unsafe { Box::from_raw(context.cast::<Context>()) };
                let result = if success { Ok(()) } else { Err("The macOS PDF print operation failed.".into()) };
                let _ = context.sender.send(result);
            }
        }
    );

    pub fn render_pdf(
        webview: tauri::webview::PlatformWebview,
        temporary: Arc<tempfile::TempPath>,
        landscape: bool,
        sender: mpsc::Sender<Result<(), String>>,
    ) {
        let failure_sender = sender.clone();
        let result = (|| -> Result<(), String> {
            let path = temporary
                .to_str()
                .ok_or("The PDF destination is not valid UTF-8.")?;
            let info = NSPrintInfo::sharedPrintInfo().copy();
            info.setPaperSize(NSSize::new(612.0, 792.0));
            info.setOrientation(if landscape {
                NSPaperOrientation::Landscape
            } else {
                NSPaperOrientation::Portrait
            });
            let margin = if landscape { 28.8 } else { 32.4 };
            info.setLeftMargin(margin);
            info.setRightMargin(margin);
            info.setTopMargin(margin);
            info.setBottomMargin(margin);
            info.setJobDisposition(unsafe { NSPrintSaveJob });
            let url = NSURL::fileURLWithPath(&NSString::from_str(path));
            unsafe {
                info.dictionary().setObject_forKey(
                    &url as &AnyObject,
                    ProtocolObject::from_ref(NSPrintJobSavingURL),
                );
                let view = (webview.inner() as *const WKWebView)
                    .as_ref()
                    .ok_or("The PDF webview is unavailable.")?;
                let window = (webview.ns_window() as *const NSWindow)
                    .as_ref()
                    .ok_or("The PDF window is unavailable.")?;
                let operation = view.printOperationWithPrintInfo(&info);
                operation.setShowsPrintPanel(false);
                operation.setShowsProgressPanel(false);
                let delegate: Retained<PrintDelegate> =
                    msg_send![super(PrintDelegate::alloc().set_ivars(())), init];
                let context = Box::into_raw(Box::new(Context {
                    sender,
                    delegate,
                    _temporary: temporary,
                }));
                operation.runOperationModalForWindow_delegate_didRunSelector_contextInfo(
                    window,
                    Some(&*(*context).delegate as &AnyObject),
                    Some(sel!(printOperationDidRun:success:contextInfo:)),
                    context.cast(),
                );
            }
            Ok(())
        })();
        if let Err(error) = result {
            let _ = failure_sender.send(Err(error));
        }
    }
}

#[cfg(target_os = "macos")]
use macos::render_pdf;

#[cfg(target_os = "windows")]
fn render_pdf(
    webview: tauri::webview::PlatformWebview,
    temporary: Arc<tempfile::TempPath>,
    landscape: bool,
    sender: mpsc::Sender<Result<(), String>>,
) {
    use std::os::windows::ffi::OsStrExt;
    use webview2_com::{
        Microsoft::Web::WebView2::Win32::{
            ICoreWebView2Environment6, ICoreWebView2_7, COREWEBVIEW2_PRINT_ORIENTATION_LANDSCAPE,
            COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT,
        },
        PrintToPdfCompletedHandler,
    };
    use windows::core::{Interface, PCWSTR};

    let completion_sender = sender.clone();
    let result = (|| -> Result<(), String> {
        unsafe {
            let environment: ICoreWebView2Environment6 = webview
                .environment()
                .cast()
                .map_err(|error| error.to_string())?;
            let settings = environment
                .CreatePrintSettings()
                .map_err(|error| error.to_string())?;
            settings
                .SetPageWidth(8.5)
                .map_err(|error| error.to_string())?;
            settings
                .SetPageHeight(11.0)
                .map_err(|error| error.to_string())?;
            let margin = if landscape { 0.4 } else { 0.45 };
            settings
                .SetMarginTop(margin)
                .map_err(|error| error.to_string())?;
            settings
                .SetMarginBottom(margin)
                .map_err(|error| error.to_string())?;
            settings
                .SetMarginLeft(margin)
                .map_err(|error| error.to_string())?;
            settings
                .SetMarginRight(margin)
                .map_err(|error| error.to_string())?;
            settings
                .SetOrientation(if landscape {
                    COREWEBVIEW2_PRINT_ORIENTATION_LANDSCAPE
                } else {
                    COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT
                })
                .map_err(|error| error.to_string())?;
            settings
                .SetShouldPrintBackgrounds(true.into())
                .map_err(|error| error.to_string())?;
            let controller = webview.controller();
            let view: ICoreWebView2_7 = controller
                .CoreWebView2()
                .map_err(|error| error.to_string())?
                .cast()
                .map_err(|error| error.to_string())?;
            let path: Vec<u16> = temporary.as_os_str().encode_wide().chain(Some(0)).collect();
            let callback = PrintToPdfCompletedHandler::create(Box::new(move |result, success| {
                let _temporary = &temporary;
                let result = result.map_err(|error| error.to_string()).and_then(|()| {
                    if success {
                        Ok(())
                    } else {
                        Err("The Windows PDF print operation failed.".into())
                    }
                });
                let _ = completion_sender.send(result);
                Ok(())
            }));
            view.PrintToPdf(PCWSTR(path.as_ptr()), &settings, &callback)
                .map_err(|error| error.to_string())?;
        }
        Ok(())
    })();
    if let Err(error) = result {
        let _ = sender.send(Err(error));
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn render_pdf(
    _webview: tauri::webview::PlatformWebview,
    _temporary: Arc<tempfile::TempPath>,
    _landscape: bool,
    sender: mpsc::Sender<Result<(), String>>,
) {
    let _ = sender.send(Err("PDF export is not supported on this platform.".into()));
}
