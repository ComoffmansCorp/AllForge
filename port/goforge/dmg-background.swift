import AppKit

// The two circles align with Finder's icon centers in dmg-layout.py.
let dest = URL(fileURLWithPath: CommandLine.arguments[1])
func color(_ hex: Int) -> NSColor {
    return NSColor(srgbRed: CGFloat(hex >> 16) / 255,
                   green: CGFloat((hex >> 8) & 255) / 255,
                   blue: CGFloat(hex & 255) / 255, alpha: 1)
}
for scale in 1...2 {
    let image = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 640 * scale, pixelsHigh: 360 * scale,
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
        bytesPerRow: 0, bitsPerPixel: 0)!
    let ctx = NSGraphicsContext(bitmapImageRep: image)!
    NSGraphicsContext.current = ctx
    ctx.cgContext.scaleBy(x: CGFloat(scale), y: CGFloat(scale))
    func label(_ text: String, _ y: CGFloat, _ size: CGFloat, _ weight: NSFont.Weight, _ ink: Int) {
        let style = NSMutableParagraphStyle()
        style.alignment = .center
        (text as NSString).draw(in: NSRect(x: 0, y: y, width: 640, height: 40),
            withAttributes: [.font: NSFont.systemFont(ofSize: size, weight: weight),
                             .foregroundColor: color(ink), .paragraphStyle: style])
    }
    color(0xEEF3F3).setFill()
    NSRect(x: 0, y: 0, width: 640, height: 360).fill()
    color(0x1B2126).setFill()
    NSRect(x: 0, y: 267, width: 640, height: 93).fill()
    label("AllForge", 302, 26, .semibold, 0xE2FAF8)
    label("Перетащите AllForge в «Программы»", 268, 14, .medium, 0xA6CBCC)
    for center in [156, 484] {
        color(0xFFFFFF).setFill()
        NSBezierPath(ovalIn: NSRect(x: center - 70, y: 109, width: 140, height: 140)).fill()
    }
    color(0x298488).setStroke()
    let arrow = NSBezierPath()
    arrow.lineCapStyle = .round
    arrow.lineJoinStyle = .round
    arrow.lineWidth = 3.5
    arrow.move(to: NSPoint(x: 288, y: 179))
    arrow.line(to: NSPoint(x: 352, y: 179))
    arrow.move(to: NSPoint(x: 338, y: 193))
    arrow.line(to: NSPoint(x: 352, y: 179))
    arrow.line(to: NSPoint(x: 338, y: 165))
    arrow.stroke()
    label("macOS   ·   Apple silicon     /     " + CommandLine.arguments[2], 7, 12, .medium, 0x506365)
    let name = scale == 1 ? "install.png" : "install@2x.png"
    try image.representation(using: .png, properties: [:])!.write(to: dest.appendingPathComponent(name))
}
