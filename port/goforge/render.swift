import AppKit
let input = URL(fileURLWithPath: CommandLine.arguments[1])
guard let image = NSImage(contentsOf: input) else {fatalError("Failed to load SVG")}
let raster = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 1024, pixelsHigh: 1024, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:raster)
image.draw(in: NSRect(x:0,y:0,width:1024,height:1024))
try raster.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath:CommandLine.arguments[2]))
