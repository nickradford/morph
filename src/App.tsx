import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Play, Download, Video } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import GIF from 'gif.js'
import gifWorkerUrl from 'gif.js/dist/gif.worker.js?url'
import tsWhammy from 'ts-whammy/src/libs'
import {
  Output,
  Mp4OutputFormat,
  BufferTarget,
  CanvasSource,
  QUALITY_HIGH,
} from 'mediabunny'
import heic2any from 'heic2any'

function App() {
  const [image1, setImage1] = useState<File | null>(null)
  const [image2, setImage2] = useState<File | null>(null)
  const [preview1, setPreview1] = useState<string | null>(null)
  const [preview2, setPreview2] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isAnimating, setIsAnimating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [generatingGIF, setGeneratingGIF] = useState(false)
  const [generatingVideo, setGeneratingVideo] = useState(false)
  const [progress, setProgress] = useState(0)
  const [gifFrames, setGifFrames] = useState(30)
  const [gifDuration, setGifDuration] = useState(5)
  const [nextImageSlot, setNextImageSlot] = useState(1)
  const [isDragging, setIsDragging] = useState(false)
  const [videoFormat, setVideoFormat] = useState<'webm' | 'mp4'>('webm')


    // Assume max resolution 800x600 for estimate
    const width = 800;
    const height = 600;
    const duration = gifDuration;
    const frames = gifFrames;

    const gifBytes = frames * width * height * 0.42; // based on actual 5.7 MB output
    const gifSize = `~${(gifBytes / 1024 / 1024).toFixed(1)} MB`;

    // MP4 size approximation based on data points: 30f=115KB, 120f=430KB, 240f=760KB
    // Using linear fit: size(KB) ≈ 3.5 * frames + 10
    const videoKB = videoFormat === 'webm' ? frames * 31.9 : 3.5 * frames + 10;
    const videoBytes = videoKB * 1024;
    const videoSize = `~${(videoBytes / 1024 / 1024).toFixed(1)} MB`;

  const processImageFile = async (file: File) => {
    setError(null)
    let processedFile = file
    if (file.type === 'image/heic' || file.type === 'image/heif' || file.name.toLowerCase().endsWith('.heic') || file.name.toLowerCase().endsWith('.heif')) {
      try {
        const convertedBlob = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.8 })
        processedFile = new File([convertedBlob as Blob], file.name.replace(/\.(heic|heif)$/i, '.jpg'), { type: 'image/jpeg' })
      } catch (error) {
        console.error('Failed to convert HEIC file:', error)
        setError('HEIC files are not supported in this browser. Please convert the image to JPEG or PNG format before uploading.')
        return null
      }
    }
    return processedFile
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, setImage: (file: File) => void, setPreview: (url: string) => void) => {
    const file = e.target.files?.[0]
    if (file) {
      const processedFile = await processImageFile(file)
      if (processedFile) {
        setImage(processedFile)
        const url = URL.createObjectURL(processedFile)
        setPreview(url)
      }
    }
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)

    const files = Array.from(e.dataTransfer.files)
      .filter(file => file.type.startsWith('image/'))
      .sort((a, b) => a.lastModified - b.lastModified) // Sort chronologically

    let currentSlot = 1
    for (const file of files) {
      const processedFile = await processImageFile(file)
      if (processedFile) {
        if (currentSlot === 1) {
          setImage1(processedFile)
          setPreview1(URL.createObjectURL(processedFile))
        } else {
          setImage2(processedFile)
          setPreview2(URL.createObjectURL(processedFile))
        }
        currentSlot = currentSlot === 1 ? 2 : 1
      }
    }
    setNextImageSlot(currentSlot)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    // Only set false if leaving the main container
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragging(false)
    }
  }

  const drawImages = (opacity1: number, opacity2: number): Promise<void> => {
    return new Promise((resolve) => {
      const canvas = canvasRef.current
      if (!canvas || !preview1 || !preview2) {
        resolve()
        return
      }

      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) {
        resolve()
        return
      }

      const img1 = new Image()
      const img2 = new Image()
      let loaded = 0

      const checkLoaded = () => {
        loaded++
        if (loaded === 2) {
          // Limit resolution to max 800x600 for smaller file size
          const maxWidth = 800
          const maxHeight = 600
          const img1Aspect = img1.width / img1.height
          const img2Aspect = img2.width / img2.height
          const maxAspect = maxWidth / maxHeight

          let targetWidth = Math.max(img1.width, img2.width)
          let targetHeight = Math.max(img1.height, img2.height)

          if (targetWidth > maxWidth || targetHeight > maxHeight) {
            if (targetWidth / targetHeight > maxAspect) {
              targetWidth = maxWidth
              targetHeight = maxWidth / Math.max(img1Aspect, img2Aspect)
            } else {
              targetHeight = maxHeight
              targetWidth = maxHeight * Math.max(img1Aspect, img2Aspect)
            }
          }

          canvas.width = targetWidth
          canvas.height = targetHeight

          ctx.clearRect(0, 0, canvas.width, canvas.height)

          // Draw first image
          ctx.globalAlpha = opacity1
          ctx.drawImage(img1, 0, 0, canvas.width, canvas.height)

          // Draw second image
          ctx.globalAlpha = opacity2
          ctx.drawImage(img2, 0, 0, canvas.width, canvas.height)

          ctx.globalAlpha = 1
          resolve()
        }
      }

      img1.onload = checkLoaded
      img2.onload = checkLoaded
      img1.src = preview1
      img2.src = preview2
    })
  }

  const animateMorph = async () => {
    if (!preview1 || !preview2) return

    setIsAnimating(true)
    const duration = gifDuration * 1000
    const frames = gifFrames
    const frameDuration = duration / frames

    for (let frame = 0; frame < frames; frame++) {
      const progress = frame / (frames - 1) // Ensure it goes from 0 to 1
      const opacity1 = 1 - progress
      const opacity2 = progress

      await drawImages(opacity1, opacity2)

      if (frame < frames - 1) {
        await new Promise(resolve => setTimeout(resolve, frameDuration))
      }
    }

    setIsAnimating(false)
  }

  useEffect(() => {
    if (preview1 && preview2 && !isAnimating) {
      animateMorph()
    }
  }, [preview1, preview2, isAnimating])

  const generateGIF = async () => {
    if (!preview1 || !preview2) return

    setGeneratingGIF(true)
    setProgress(0)

    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!

    // Preload images
    const img1 = new Image()
    const img2 = new Image()

    await new Promise((resolve, reject) => {
      let loaded = 0
      const onLoad = () => {
        loaded++
        if (loaded === 2) resolve(null)
      }
      const onError = reject

      img1.onload = onLoad
      img2.onload = onLoad
      img1.onerror = onError
      img2.onerror = onError

      img1.src = preview1
      img2.src = preview2
    })

    // Set canvas size
    const maxWidth = 800
    const maxHeight = 600
    const img1Aspect = img1.width / img1.height
    const img2Aspect = img2.width / img2.height

    let targetWidth = Math.max(img1.width, img2.width)
    let targetHeight = Math.max(img1.height, img2.height)

    if (targetWidth > maxWidth || targetHeight > maxHeight) {
      if (targetWidth / targetHeight > maxWidth / maxHeight) {
        targetWidth = maxWidth
        targetHeight = maxWidth / Math.max(img1Aspect, img2Aspect)
      } else {
        targetHeight = maxHeight
        targetWidth = maxHeight * Math.max(img1Aspect, img2Aspect)
      }
    }

    canvas.width = targetWidth
    canvas.height = targetHeight

    const gif = new GIF({
      workers: 2,
      workerScript: gifWorkerUrl,
      quality: 25, // Increased for better compression (smaller file size)
      repeat: 0, // Infinite loop
      width: canvas.width,
      height: canvas.height,
    })

    const frames = gifFrames
    const durationMs = gifDuration * 1000
    const delayPerFrame = Math.round(durationMs / frames)

    for (let frame = 0; frame < frames; frame++) {
      const progressValue = frame / frames
      const opacity1 = 1 - progressValue
      const opacity2 = progressValue

      ctx.clearRect(0, 0, canvas.width, canvas.height)

      // Draw first image
      ctx.globalAlpha = opacity1
      ctx.drawImage(img1, 0, 0, canvas.width, canvas.height)

      // Draw second image
      ctx.globalAlpha = opacity2
      ctx.drawImage(img2, 0, 0, canvas.width, canvas.height)

      ctx.globalAlpha = 1

      // Create a copy of the current frame
      const frameCanvas = document.createElement('canvas')
      frameCanvas.width = canvas.width
      frameCanvas.height = canvas.height
      const frameCtx = frameCanvas.getContext('2d')!
      frameCtx.drawImage(canvas, 0, 0)

      gif.addFrame(frameCanvas, { delay: delayPerFrame })
      setProgress(((frame + 1) / frames) * 100)
    }

    gif.render()

    gif.on('finished', (blob: Blob) => {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'morph.gif'
      a.click()
      setGeneratingGIF(false)
      setProgress(0)
    })

    gif.on('error', (error: any) => {
      console.error('GIF generation error:', error)
      setGeneratingGIF(false)
      setProgress(0)
      setError('Failed to generate GIF. Please try again.')
    })
  }

  const generateVideo = async () => {
    if (!preview1 || !preview2) return

    setGeneratingVideo(true)
    setProgress(0)

    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const frames = gifFrames
    const framerate = gifFrames / gifDuration

    // First, draw to set canvas size
    await drawImages(0, 0)

    if (videoFormat === 'mp4') {
      // Use mediabunny for MP4
      const output = new Output({
        format: new Mp4OutputFormat(),
        target: new BufferTarget(),
      })

      const canvasSource = new CanvasSource(canvas, {
        codec: 'avc',
        bitrate: QUALITY_HIGH,
      })

      output.addVideoTrack(canvasSource)

      await output.start()

      for (let frame = 0; frame < frames; frame++) {
        const progressValue = frame / (frames - 1)
        const opacity1 = 1 - progressValue
        const opacity2 = progressValue

        await drawImages(opacity1, opacity2)
        const timestamp = frame / framerate
        const duration = 1 / framerate
        await canvasSource.add(timestamp, duration)
        setProgress(((frame + 1) / frames) * 100)
      }

      await output.finalize()
      const buffer = output.target.buffer
      const blob = new Blob([buffer], { type: 'video/mp4' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'morph.mp4'
      a.click()
    } else {
      // Use tsWhammy for WebM
      const images: string[] = []

      for (let frame = 0; frame < frames; frame++) {
        const progressValue = frame / (frames - 1)
        const opacity1 = 1 - progressValue
        const opacity2 = progressValue

        await drawImages(opacity1, opacity2)
        const dataUrl = canvas.toDataURL('image/webp')
        if (dataUrl) {
          images.push(dataUrl)
        }
        setProgress(((frame + 1) / frames) * 100)
      }

      const blob = tsWhammy.fromImageArrayWithOptions(images, { duration: gifDuration })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'morph.webm'
      a.click()
    }

    setGeneratingVideo(false)
    setProgress(0)
  }

  return (
    <div
      className={`w-full min-h-screen flex items-center justify-center py-8 ${isDragging ? 'bg-blue-50' : ''}`}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="max-w-6xl mx-auto px-4">
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-4">
            Image Morph Tool
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Upload two images and create stunning morphing animations as GIF or video files
          </p>
        </div>
      {error && <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg mb-4 shadow-sm">{error}</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mb-4">
        <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
              Image 1
            </CardTitle>
          </CardHeader>
          <CardContent>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleImageUpload(e, setImage1, setPreview1)}
              className="mb-4 w-full file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 file:cursor-pointer"
            />
            {preview1 && <img src={preview1} alt="Image 1" className="max-w-full max-h-48 object-contain rounded-lg shadow-md border" />}
          </CardContent>
        </Card>
        <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <div className="w-2 h-2 bg-purple-500 rounded-full"></div>
              Image 2
            </CardTitle>
          </CardHeader>
          <CardContent>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleImageUpload(e, setImage2, setPreview2)}
              className="mb-4 w-full file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 file:cursor-pointer"
            />
            {preview2 && <img src={preview2} alt="Image 2" className="max-w-full max-h-48 object-contain rounded-lg shadow-md border" />}
          </CardContent>
        </Card>
        <Card className="shadow-lg xl:col-span-1">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                Preview
              </CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const tempImage = image1
                  const tempPreview = preview1
                  setImage1(image2)
                  setPreview1(preview2)
                  setImage2(tempImage)
                  setPreview2(tempPreview)
                }}
                disabled={!preview1 || !preview2}
              >
                🔄 Swap
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <canvas ref={canvasRef} className="border-2 border-dashed border-slate-300 rounded-lg max-w-full h-auto mx-auto block shadow-inner bg-slate-50" />
          </CardContent>
        </Card>
      </div>
      <Card className="mb-6 shadow-lg">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <div className="w-2 h-2 bg-orange-500 rounded-full"></div>
            Animation Settings
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-6 items-end flex-wrap">
            <div>
              <label className="block text-sm font-medium mb-2 text-gray-700">GIF Frames</label>
              <input
                type="number"
                value={gifFrames}
                onChange={(e) => setGifFrames(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-24 h-10 px-3 py-2 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                min="1"
                max="100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2 text-gray-700">Duration (seconds)</label>
              <input
                type="number"
                value={gifDuration}
                onChange={(e) => setGifDuration(Math.max(1, parseFloat(e.target.value) || 1))}
                className="w-28 h-10 px-3 py-2 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                min="1"
                max="60"
                step="0.5"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2 text-gray-700">FPS</label>
              <div className="w-20 h-10 px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-700 text-center flex items-center justify-center">
                {(gifFrames / gifDuration).toFixed(1)}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2 text-gray-700">Video Format</label>
              <Select value={videoFormat} onValueChange={(value: 'webm' | 'mp4') => setVideoFormat(value)}>
                <SelectTrigger className="w-24 h-10 px-3 py-2 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="webm">WebM</SelectItem>
                  <SelectItem value="mp4">MP4</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>
      {(generatingGIF || generatingVideo) && (
        <div className="mb-4">
          <div className="flex justify-between text-sm mb-2">
            <span>{generatingGIF ? 'Generating GIF...' : 'Generating Video...'}</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} className="w-full" />
        </div>
      )}
      <div className="flex gap-3 flex-wrap justify-center items-center">
        <Button
          onClick={animateMorph}
          disabled={!preview1 || !preview2 || isAnimating || generatingGIF || generatingVideo}
          className="bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 shadow-lg hover:shadow-xl transition-all duration-200"
        >
          <Play className="w-4 h-4 mr-2" />
          {isAnimating ? 'Animating...' : 'Animate Morph'}
        </Button>
        <Button
          onClick={generateGIF}
          disabled={!preview1 || !preview2 || generatingGIF || generatingVideo}
          className="bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 shadow-lg hover:shadow-xl transition-all duration-200"
        >
          <Download className="w-4 h-4 mr-2" />
          {generatingGIF ? 'Generating GIF...' : preview1 && preview2 ? `Download GIF (${gifSize})` : 'Download GIF'}
        </Button>
        <Button
          onClick={generateVideo}
          disabled={!preview1 || !preview2 || generatingGIF || generatingVideo}
          className="bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 shadow-lg hover:shadow-xl transition-all duration-200"
        >
          <Video className="w-4 h-4 mr-2" />
          {generatingVideo ? 'Generating Video...' : preview1 && preview2 ? `Download ${videoFormat.toUpperCase()} (${videoSize})` : `Download ${videoFormat.toUpperCase()}`}
        </Button>
      </div>
      </div>
    </div>
  )
}

export default App
