import { useEffect, useRef } from 'react'
import type { ImageAsset } from '../../lib/types'
import { imageUrl } from '../../lib/images'
import { useSite } from '../../context/SiteContext'

const DURATION = 1600
const LOAD_TIMEOUT = 1500

const VERTEX = `attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;uv.y=1.-uv.y;gl_Position=vec4(p,0,1);}`

// A drop falling into still water: a wave spreads out from the centre, bending the photo as it
// passes, and the next photo shows inside the wave front. A little light catches each crest.
const FRAGMENT = `precision mediump float;varying vec2 uv;
uniform sampler2D a,b;uniform float t,ar;uniform vec2 ia,ib,fa,fb;
vec2 cover(vec2 u,vec2 size,vec2 focus){
  float s=ar/(size.x/size.y);
  vec2 vis=s>1.?vec2(1.,1./s):vec2(s,1.);
  return u*vis+focus*(1.-vis);
}
void main(){
  vec2 c=uv-.5;c.x*=ar;float d=length(c);
  float R=t*(length(vec2(ar*.5,.5))+.12);
  float w=d-R;
  float amp=.022*(1.-t)*smoothstep(0.,.06,t)*exp(-w*w*22.);
  float ripple=sin(d*55.-t*22.)*amp;
  vec2 dir=d>0.?c/d:vec2(0.);dir.x/=ar;
  vec2 u=clamp(uv+dir*ripple,0.,1.);
  float m=smoothstep(.06,-.06,w);
  vec4 A=texture2D(a,cover(u,ia,fa)),B=texture2D(b,cover(u,ib,fb));
  vec4 col=mix(A,B,m);
  col.rgb+=ripple*3.;
  gl_FragColor=col;
}`

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

const focus = (image: ImageAsset) => [(image.focusX ?? 50) / 100, (image.focusY ?? 50) / 100] as const

/**
 * Draws the change from one photo to the next as a water ripple, on a canvas over the slider.
 * Calls onDone when the ripple has finished, or onFail straight away if the browser can't draw it
 * (no WebGL, or the photos don't load in time), so the slider can fall back to a simple fade.
 */
export function WaterRipple({ from, to, onDone, onFail }: { from: ImageAsset | null; to: ImageAsset | null; onDone: () => void; onFail: () => void }) {
  const { site } = useSite()
  const boxRef = useRef<HTMLDivElement>(null)
  const done = useRef(onDone)
  const fail = useRef(onFail)
  done.current = onDone
  fail.current = onFail
  const wm = site.watermark

  useEffect(() => {
    const box = boxRef.current
    if (!box || !from?.src || !to?.src) return fail.current()
    // A fresh canvas each time, so its drawing context can be released cleanly afterwards.
    const canvas = document.createElement('canvas')
    canvas.className = 'absolute inset-0 h-full w-full'
    box.appendChild(canvas)
    const gl = canvas.getContext('webgl', { premultipliedAlpha: false, antialias: false })
    if (!gl) {
      canvas.remove()
      return fail.current()
    }

    let cancelled = false
    let frame = 0
    const timer = window.setTimeout(() => {
      cancelled = true
      fail.current()
    }, LOAD_TIMEOUT)

    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return s
    }
    const program = gl.createProgram()!
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      window.clearTimeout(timer)
      fail.current()
      return
    }
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(program, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const U = (n: string) => gl.getUniformLocation(program, n)
    gl.uniform1i(U('a'), 0)
    gl.uniform1i(U('b'), 1)

    const texture = (unit: number, img: HTMLImageElement) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    }

    Promise.all([loadImage(imageUrl(from.src, 1600, wm)), loadImage(imageUrl(to.src, 1600, wm))])
      .then(([a, b]) => {
        if (cancelled) return
        window.clearTimeout(timer)
        try {
          texture(0, a)
          texture(1, b)
        } catch {
          cancelled = true
          return fail.current()
        }
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        canvas.width = Math.round(canvas.clientWidth * dpr)
        canvas.height = Math.round(canvas.clientHeight * dpr)
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.uniform1f(U('ar'), canvas.width / canvas.height)
        gl.uniform2f(U('ia'), a.naturalWidth, a.naturalHeight)
        gl.uniform2f(U('ib'), b.naturalWidth, b.naturalHeight)
        gl.uniform2f(U('fa'), ...focus(from))
        gl.uniform2f(U('fb'), ...focus(to))
        const start = performance.now()
        const draw = (now: number) => {
          if (cancelled) return
          const p = Math.min((now - start) / DURATION, 1)
          gl.uniform1f(U('t'), p)
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
          if (p < 1) frame = requestAnimationFrame(draw)
          else done.current()
        }
        frame = requestAnimationFrame(draw)
      })
      .catch(() => {
        if (cancelled) return
        cancelled = true
        window.clearTimeout(timer)
        fail.current()
      })

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    }
    // A new ripple is mounted for every change of photo, so this runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <div ref={boxRef} className="absolute inset-0" aria-hidden="true" />
}
