# Image Morph Tool

A web-based tool for creating smooth morphing animations between two images. Generate stunning transitions as GIFs or MP4/WebM videos with customizable settings.

## Features

- **Drag & Drop Upload**: Easily upload two images to morph between
- **Real-time Preview**: See the morphing animation instantly after uploading images
- **Multiple Output Formats**: Export as GIF, MP4, or WebM
- **Customizable Settings**:
  - Adjustable frame count and duration
  - Automatic FPS calculation
  - Format selection (WebM/MP4)
- **Responsive Design**: Works on desktop and mobile devices

- **Size Estimates**: Get approximate file sizes before downloading

## How to Use

1. **Upload Images**: Drag and drop or click to select two images
2. **Adjust Settings**: Modify frame count, duration, and video format as needed
3. **Preview**: The morph animation starts automatically once both images are loaded
4. **Download**: Generate and download your animation in your preferred format

## Technical Details

- Built with React, TypeScript, and Vite
- Uses HTML5 Canvas for rendering
- GIF generation via gif.js
- Video encoding with mediabunny (MP4) and ts-whammy (WebM)
- Responsive UI with Tailwind CSS
- Supports modern browsers with WebCodecs API support

## Development

```bash
# Install dependencies
pnpm install

# Start development server
pnpm dev

# Build for production
pnpm build

# Preview production build
pnpm preview
```

## Browser Support

Requires a modern browser with support for:
- WebCodecs API (for MP4/WebM encoding)
- HTML5 Canvas
- ES2021 features

## License

MIT License
