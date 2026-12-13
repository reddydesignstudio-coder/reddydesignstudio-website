import { useLayoutEffect, useRef, useState } from "react";
import {
  focusPosition,
  imageSrcSet,
  imageUrl,
  type CropFrame,
} from "../../lib/images";
import type { ImageAsset } from "../../lib/types";
import { Placeholder } from "./Placeholder";
import { useSite } from "../../context/SiteContext";

interface Props {
  image: ImageAsset | null | undefined;
  sizes?: string;
  className?: string;
  imgClassName?: string;
  /** Load straight away (for the first screen). Otherwise the image loads as it nears the screen. */
  priority?: boolean;
  placeholderLabel?: string;
  tone?: "light" | "dark";
  fit?: "cover" | "contain";
  cornerLabel?: boolean;
  /** false keeps the studio watermark off this photo (the home slider). */
  watermark?: boolean;
}

/** Responsive, lazy-loaded image that crops without distortion and falls back to a placeholder. */
export function SmartImage({
  image,
  sizes = "100vw",
  className = "",
  imgClassName = "",
  priority = false,
  placeholderLabel,
  tone,
  fit = "cover",
  cornerLabel = false,
  watermark = true,
}: Props) {
  const { site } = useSite();
  // If a watermarked photo ever fails to load, fall back to the plain photo instead of a broken image.
  const [wmFailed, setWmFailed] = useState(false);
  const wm = wmFailed || !watermark ? null : site.watermark;
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const mode = image?.fit === "contain" ? "contain" : fit;
  const boxRef = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState<number | null>(null);
  // With the watermark on, a photo that will be cropped to fit its frame is cropped by Cloudinary first,
  // so the watermark sits in the corner people actually see. That needs the frame's shape.
  const needsFrame = Boolean(
    wm?.enabled &&
    wm.overlayId &&
    mode === "cover" &&
    image?.width &&
    image?.height &&
    /res\.cloudinary\.com/.test(image?.src ?? ""),
  );

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!needsFrame || !el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width) return;
      // A box with no height of its own (a gallery photo at its natural size) takes the photo's own shape,
      // so the photo is never cut and always appears.
      const own = (image?.width ?? 1) / (image?.height ?? 1);
      const next = Math.round((height ? width / height : own) * 100) / 100;
      // Only change on a real change of shape, so resizing the window doesn't reload photos constantly.
      setAspect((cur) => (cur && Math.abs(cur / next - 1) < 0.04 ? cur : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [needsFrame, image?.width, image?.height]);

  if (!image?.src || failed) {
    return (
      <div className={className}>
        <Placeholder
          label={failed ? "Image unavailable" : placeholderLabel}
          tone={tone}
          corner={cornerLabel}
        />
      </div>
    );
  }
  return (
    <div ref={boxRef} className={`overflow-hidden bg-sand ${className}`}>
      {(!needsFrame || aspect) &&
        (() => {
          const crop: CropFrame | null =
            needsFrame && aspect
              ? {
                  aspect,
                  focusX: image.focusX,
                  focusY: image.focusY,
                  width: image.width!,
                  height: image.height!,
                }
              : null;
          return (
            <img
              src={imageUrl(image.src, 1600, wm, crop)}
              srcSet={imageSrcSet(image.src, image.width, wm, crop)}
              sizes={sizes}
              alt={image.alt || ""}
              width={image.width}
              height={image.height}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              fetchPriority={priority ? "high" : "auto"}
              onError={() =>
                wm?.enabled && !wmFailed ? setWmFailed(true) : setFailed(true)
              }
              onLoad={() => setLoaded(true)}
              style={{ objectPosition: focusPosition(image) }}
              className={`h-full w-full ${mode === "cover" ? "object-cover" : "object-contain"} transition-opacity duration-700 ${loaded ? "opacity-100" : "opacity-0"} ${imgClassName}`}
            />
          );
        })()}
    </div>
  );
}
