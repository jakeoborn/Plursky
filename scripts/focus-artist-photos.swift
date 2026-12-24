// Face boxes for artist photos, by Apple's on-device Vision face DETECTOR (it
// finds that there is a face and where; it never says whose). One line per
// file: name, width, height, then x,y,w,h fractions (top-left origin) per face.
//   swiftc -O scripts/focus-artist-photos.swift -o <tool> && <tool> file...
import AppKit
import Vision

let files = Array(CommandLine.arguments.dropFirst())
let lock = DispatchQueue(label: "out")
var lines = [Int: String]()
DispatchQueue.concurrentPerform(iterations: files.count) { i in
  autoreleasepool {
    guard let img = NSImage(contentsOfFile: files[i]),
          let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return }
    let req = VNDetectFaceRectanglesRequest()
    try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([req])
    let boxes = (req.results ?? []).filter { $0.confidence > 0.5 }.map { f -> String in
      let b = f.boundingBox
      return String(format: "%.4f,%.4f,%.4f,%.4f", b.minX, 1 - b.maxY, b.width, b.height)
    }
    lock.sync { lines[i] = ([files[i], "\(cg.width)", "\(cg.height)"] + boxes).joined(separator: "\t") }
  }
}
for i in files.indices { if let l = lines[i] { print(l) } }
