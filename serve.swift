// Local development server. Run from the repository root with swift serve.swift [port].
import Foundation
import Dispatch
#if canImport(Darwin)
import Darwin
let stream = SOCK_STREAM
#else
import Glibc
let stream = Int32(SOCK_STREAM.rawValue)
#endif

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath, isDirectory: true)
    .resolvingSymlinksInPath()
let types = [
    "html": "text/html; charset=utf-8", "css": "text/css; charset=utf-8",
    "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8",
    "json": "application/json", "map": "application/json", "wasm": "application/wasm",
    "txt": "text/plain; charset=utf-8", "md": "text/markdown; charset=utf-8",
    "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif",
    "webp": "image/webp", "avif": "image/avif", "svg": "image/svg+xml", "ico": "image/x-icon",
    "woff": "font/woff", "woff2": "font/woff2", "ttf": "font/ttf", "mp4": "video/mp4",
]

// Report a failed module graph on the page, without moving the doctype (#53).
let loadGuard = #"""
<script>addEventListener('error',function(e){var s=e.target;
if(!s||s.tagName!=='SCRIPT')return;var m='SwiftUI-For-Web: '+(s.src||'an inline module')+
' or a module it imports failed to load, so nothing rendered. The network tab names the failed file; reload to retry.';
console.error(m);var p=document.createElement('pre');p.textContent=m;p.setAttribute('role','alert');
p.style.cssText='margin:16px;padding:12px;border:1px solid #c00;color:#c00;white-space:pre-wrap;font:13px ui-monospace,monospace';
(document.body||document.documentElement).prepend(p)},true)</script>
"""#

func guardedHTML(_ data: Data) -> Data {
    var html = String(decoding: data, as: UTF8.self)
    let options: String.CompareOptions = [.caseInsensitive, .regularExpression]
    let insertion = html.range(of: #"<head(?:\s[^>]*)?>"#, options: options)?.upperBound
        ?? html.range(of: #"</head\s*>"#, options: options)?.lowerBound
        ?? html.range(of: #"<!doctype[^>]*>"#, options: options)?.upperBound
        ?? html.range(of: #"<body[\s>]"#, options: options)?.lowerBound
        ?? html.startIndex
    html.insert(contentsOf: loadGuard, at: insertion)
    return Data(html.utf8)
}

func sendAll(_ socket: Int32, _ data: Data) {
    data.withUnsafeBytes { bytes in
        guard let start = bytes.baseAddress else { return }
        var sent = 0
        while sent < bytes.count {
            let n = send(socket, start.advanced(by: sent), bytes.count - sent, 0)
            if n < 0 && errno == EINTR { continue }
            guard n > 0 else { return }
            sent += n
        }
    }
}

// Check the resolved path too, including directory indexes reached via symlinks.
func allowed(_ file: URL) -> Bool {
    let parts = file.pathComponents
    return parts.starts(with: root.pathComponents)
        && !parts.dropFirst(root.pathComponents.count).contains { $0.hasPrefix(".") }
}

func serve(_ socket: Int32) {
    defer { close(socket) }
    var timeout = timeval(tv_sec: 5, tv_usec: 0)
    for option in [SO_RCVTIMEO, SO_SNDTIMEO] {
        setsockopt(socket, SOL_SOCKET, option, &timeout, socklen_t(MemoryLayout<timeval>.size))
    }
    var request = Data()
    var buffer = [UInt8](repeating: 0, count: 4096)
    while request.range(of: Data("\r\n\r\n".utf8)) == nil {
        guard request.count < 16384 else { return }
        let count = recv(socket, &buffer, buffer.count, 0)
        guard count > 0 else { return }
        request.append(contentsOf: buffer.prefix(count))
    }
    let line = String(decoding: request.prefix { $0 != 13 }, as: UTF8.self)
    let fields = line.split(separator: " ")
    func reply(_ status: String, _ body: Data = Data(), type: String = "text/plain", extra: String = "") {
        // The Playground imports ES modules from a sandboxed, opaque origin.
        let headers = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\n"
            + "Cache-Control: max-age=2\r\nAccess-Control-Allow-Origin: *\r\n\(extra)Connection: close\r\n\r\n"
        sendAll(socket, Data(headers.utf8))
        if fields.first != "HEAD" { sendAll(socket, body) }
    }
    guard fields.count == 3 else { return reply("400 Bad Request") }
    guard fields[0] == "GET" || fields[0] == "HEAD" else {
        return reply("405 Method Not Allowed", extra: "Allow: GET, HEAD\r\n")
    }
    let target = fields[1]
    let path = target.prefix { $0 != "?" }
    guard target.utf8.allSatisfy({ $0 >= 33 && $0 < 127 }),
          let decoded = path.removingPercentEncoding, decoded.hasPrefix("/"),
          !decoded.hasPrefix("//"), !decoded.contains("\\"), !decoded.contains("\0"),
          !decoded.split(separator: "/").contains(where: { $0.hasPrefix(".") })
    else { return reply("400 Bad Request") }

    var file = root.appendingPathComponent(decoded).resolvingSymlinksInPath()
    var directory: ObjCBool = false
    guard allowed(file), FileManager.default.fileExists(atPath: file.path, isDirectory: &directory)
    else { return reply("404 Not Found") }
    if directory.boolValue {
        if !path.hasSuffix("/") {
            return reply("301 Moved Permanently", extra: "Location: \(path)/\(target.dropFirst(path.count))\r\n")
        }
        file = file.appendingPathComponent("index.html").resolvingSymlinksInPath()
    }
    guard allowed(file), (try? file.resourceValues(forKeys: [.isRegularFileKey]))?.isRegularFile == true,
          let data = try? Data(contentsOf: file) else { return reply("404 Not Found") }
    let ext = file.pathExtension.lowercased()
    reply("200 OK", ext == "html" ? guardedHTML(data) : data, type: types[ext] ?? "application/octet-stream")
}

guard CommandLine.arguments.count <= 2, let port = UInt16(CommandLine.arguments.dropFirst().first ?? "8000")
else {
    FileHandle.standardError.write(Data("Usage: swift serve.swift [port]\n".utf8))
    exit(1)
}
signal(SIGPIPE, SIG_IGN)
let listener = socket(AF_INET, stream, 0)
guard listener >= 0 else { perror("socket"); exit(1) }
var reuse: Int32 = 1
setsockopt(listener, SOL_SOCKET, SO_REUSEADDR, &reuse, socklen_t(MemoryLayout<Int32>.size))
var address = sockaddr_in()
var length = socklen_t(MemoryLayout<sockaddr_in>.size)
#if canImport(Darwin)
address.sin_len = UInt8(length)
#endif
address.sin_family = sa_family_t(AF_INET)
address.sin_port = port.bigEndian
address.sin_addr.s_addr = inet_addr("127.0.0.1")
withUnsafeMutablePointer(to: &address) { pointer in
    pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { addr in
        guard bind(listener, addr, length) == 0 else { perror("bind"); exit(1) }
        guard getsockname(listener, addr, &length) == 0 else { perror("getsockname"); exit(1) }
    }
}
// Cold loads request dozens of modules at once. Keep a large listen queue (#53).
guard listen(listener, 1024) == 0 else { perror("listen"); exit(1) }
let url = "http://127.0.0.1:\(UInt16(bigEndian: address.sin_port))/"
FileHandle.standardOutput.write(Data("Serving on \(url)\n".utf8))
while true {
    let client = accept(listener, nil, nil)
    if client < 0 && errno == EINTR { continue }
    guard client >= 0 else { perror("accept"); exit(1) }
    DispatchQueue.global().async { serve(client) }
}
