import { useEffect, useRef, useState } from 'react'
import Cropper from 'react-easy-crop'
import { cropPhoto, type CropArea } from '@shared/lib/crop-photo'
import { Button } from '@shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@shared/ui/dialog'
import { useTranslation } from 'react-i18next'

interface PhotoPickerProps {
  label: string
  disabled?: boolean
  onPicked: (photo: Blob) => void
}

/**
 * Cropping and scaling happen here in the browser, so the server only ever receives a small finished
 * image.
 */
export function PhotoPicker({ label, disabled, onPicked }: PhotoPickerProps) {
  const input = useRef<HTMLInputElement>(null)
  const { t } = useTranslation()
  const [source, setSource] = useState<string | null>(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState<CropArea | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => {
    if (source) URL.revokeObjectURL(source)
  }, [source])

  const close = () => {
    setSource(null)
    setError(null)
    if (input.current) input.current.value = ''
  }

  const confirm = async () => {
    if (!source || !area) return
    try {
      onPicked(await cropPhoto(source, area))
      close()
    } catch {
      setError(t('photo.readFailed'))
    }
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label={label}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (!file) return
          setCrop({ x: 0, y: 0 })
          setZoom(1)
          setSource(URL.createObjectURL(file))
        }}
      />
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
        {label}
      </Button>

      <Dialog open={source !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('photo.cropTitle')}</DialogTitle>
            <DialogDescription>{t('photo.cropHint')}</DialogDescription>
          </DialogHeader>
          {source && (
            <div className="relative h-72 w-full overflow-hidden rounded-md bg-muted">
              <Cropper
                image={source}
                crop={crop}
                zoom={zoom}
                aspect={1}
                cropShape="round"
                showGrid={false}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={(_, pixels) => setArea(pixels)}
              />
            </div>
          )}
          <input
            type="range"
            aria-label={t('photo.zoom')}
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-full accent-primary"
          />
          {error && <p role="alert" className="text-small text-red-ink">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              {t('common.cancel')}
            </Button>
            <Button type="button" disabled={!area} onClick={confirm}>
              {t('photo.use')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
