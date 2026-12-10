# Baby Monitor

A browser-only baby sleep monitor. It shows a live camera, detects the COCO **person** class with YOLO, lets you draw monitoring boundaries on the video, and alerts when that person enters or leaves a boundary.

Person detection is not baby identification. Click the box that is your baby and press **Lock Baby**. After that, the app follows that ByteTrack id only. Another person does not replace it. If the track is lost, the screen says **BABY TRACKING LOST** until you reacquire the same id or lock a different person yourself.

Video stays on the device. There is no backend and no upload.

## Install and run

```bash
npm install
npm run download-model
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5171` or `http://localhost:5173`). Camera access and the faster WebGPU path both require `http://localhost` or `https://`.

```bash
npm test
npm run build
npm run preview
```

## YOLO model setup

The app uses the official [`@ultralytics/yolo`](https://www.npmjs.com/package/@ultralytics/yolo) browser package:

```js
import { YOLO } from '@ultralytics/yolo'

const model = await YOLO.load('/models/yolo26n.onnx', { device: 'auto' })
const results = await model.predict(video, { conf: 0.35, iou: 0.5, classes: [personClassId] })
```

`YOLO.load` reads an ONNX file. `predict` accepts the `<video>` element directly. `device: 'auto'` uses WebGPU when the browser has a working adapter, and otherwise falls back to CPU/WebAssembly. `model.device` is `webgpu` or `cpu`.

The checked-in weights are Ultralytics **YOLO26n** detection (`yolo26n.onnx`, about 10 MB), the COCO model published with the Ultralytics assets release:

`https://github.com/ultralytics/assets/releases/download/v8.4.0/yolo26n.onnx`

`npm run download-model` saves that file to `public/models/yolo26n.onnx`. The dev server then exposes it at `/models/yolo26n.onnx`.

GitHub release files do not send `Access-Control-Allow-Origin`, so the page cannot `fetch` that URL itself. Host the file on the same origin, or use **Load ONNX** in the sidebar to pick a local `.onnx` file. A compatible file is an Ultralytics detection export (YOLOv8, YOLO11, or YOLO26) with the embedded metadata this package expects (`task`, class names, image size). Class id `0` is `person` on the standard COCO models. The loader reads `model.names` and filters to the id whose name is `person`.

On first load, ONNX Runtime Web also downloads its runtime (about 25 MB) from `cdn.pyke.io`. The browser caches it. Vite sends `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` so the threaded WebAssembly build can use `SharedArrayBuffer` without blocking that CDN.

### Browser support

- Chrome or Edge on desktop are the reliable choices. WebGPU needs a secure context.
- Firefox works when WebGPU is available; otherwise inference uses the slower CPU/wasm path.
- Allow the camera when you click **Start camera**. Permission denial, a missing camera, and a camera that is already in use are reported in the live view.
- Safari and some locked-down browsers may fail to start the threaded ONNX runtime or `captureStream` demo. Use the error text on screen, or load the model file manually.
- The tab must stay open. Inference pauses while the tab is hidden.

## Detection pipeline

1. `useCamera` opens one `getUserMedia` stream, or the simulated demo draws into a canvas and plays `canvas.captureStream()` in the same `<video>`.
2. When the camera is live and the model is ready, `useYOLO` runs a `requestAnimationFrame` loop. It will not start a new `predict` until the previous one finishes. The target rate is 5–10 FPS (default 8). If a frame takes longer, the achieved rate drops on its own.
3. Live frames call `model.track` with `bytetrack.yaml` from `@ultralytics/yolo`. That tracker is already in the package, so no second tracking library is installed. Boxes can include an `id`. Demo frames are not sent to YOLO; they use fixed simulated ids 1 and 2.
4. Before a lock, every person box is drawn. Click one, then **Lock Baby**. `objectTracker.js` keeps that id, coasts with the last velocity during a short gap, and will not attach a different id. **Reacquire** resumes only the locked id. **Reset** clears the lock and the ByteTrack memory.
5. The tracking point is the center of the locked box, or the bottom center if you change **Tracking point**. It is not the box's top-left corner.
6. `boundaryUtils.js` compares that point with rectangles, circles, and polygons, and compares consecutive points against lines. A fast jump whose path cuts through a shape still counts. A small hysteresis band ignores edge jitter.
7. Movement uses smoothed speed. The first sustained motion is a normal alert. Motion that stays above the wake threshold for the configured duration is a high alert. It is a possible wake-up indicator, not proof the baby is awake.
8. Boundary enter and leave are critical alerts. The banner stays until **Acknowledge alert**. **Stop alarm** silences the sound and leaves the banner up. A normal movement alert does not replace a critical one.

The simulated demo never calls YOLO. Its figures and boxes are labeled **Simulated**.

## Camera and Konva coordinates

The `<video>` uses `object-fit: contain`, so the frame is uniformly scaled and may be letterboxed. Konva is a transparent layer of the same size as the container.

`getVideoContentRect` finds the rectangle where the frame is actually drawn:

- If the container is wider than the video, there are bars on the left and right.
- If the container is taller than the video, there are bars above and below.

Boundary points are stored as fractions of the frame, not pixels of the window. To draw a shape, the app maps those fractions through the content rectangle:

`stageX = content.x + normalizedX * content.width`

A pointer click goes the other way. A circle radius is stored as a fraction of frame width, which stays a circle on screen because the video is not stretched. Resizing the window only changes the content rectangle, so the same stored shape stays on the same part of the picture.

YOLO boxes use the same mapping: pixel `x1,y1,x2,y2` divided by `results.width` and `results.height`, then placed in the content rectangle.

## Test a boundary crossing

Simulated path, no camera:

1. Click **Simulated demo**. The figure starts inside the drawn crib and steps outside after about 5 seconds, then returns. The loop is 16 seconds.
2. Click **Place demo crib boundary**, or choose **Rectangle** and drag your own area over the crib.
3. Set **Alert when** to entering, leaving, or both. The default is both.
4. Click **Start monitoring** while the figure is still inside the crib.
5. After the figure crosses the rectangle, a full-width banner shows "CRITICAL ALERT: BABY LEFT THE MONITORING BOUNDARY". It stays up if the figure walks back in. **Acknowledge alert** clears it. Sound plays if sound is enabled.
6. Optional: click the crib figure's box and **Lock Baby**. The second simulated person keeps moving and does not replace that lock.
7. Draw a **Line** across the path. Crossing to the left of the line's direction counts as entering. The check uses the signed side of the segment and ignores the infinite extension past its endpoints.
8. **Simulate significant movement** shakes the figure so the status can become "Possible wake-up / significant movement." That is only a movement indicator.
9. **Simulate detection loss** hides the figure. A brief gap does not immediately mean the baby left. A longer gap can raise "Baby detection lost." If the baby was locked, the status becomes **BABY TRACKING LOST** instead of following the other simulated person.

With a real camera:

1. Wait until the header says **YOLO ready**.
2. Click **Start camera** and allow access. A green box is a real person detection with a ByteTrack id. Click your baby, then **Lock Baby**. A yellow box is only used in the demo.
3. Draw a boundary, click **Start monitoring**, and let the locked baby cross it. Stand still inside the area for a moment first so the app can learn the starting side. The first stable position does not alert.
4. One noisy frame will not alert. The default is 3 consistent detections, then an 8 second cooldown.

## Limits

- The model detects "person," not "this baby." Lock the right box yourself. A blanket, darkness, or a blocked camera can drop the track. The app then shows uncertain or **BABY TRACKING LOST**. It does not silently follow someone else, and it does not treat a lost track as proof the baby is safe.
- CPU inference can be well under the 5 FPS target on a modest laptop. WebGPU is much faster. The first load compiles the runtime and can take several seconds.
- The app pauses inference while the tab is hidden. A rectangle exit that is visible on the next frames can still alert. A line crossing that happens entirely in the gap can be missed, because a line needs the path between processed positions.
- Alerts are armed only after **Start monitoring**, so drawing a shape does not beep. Turning monitoring on relearns the current side and does not alert for it.
- Browser notifications need permission. Some browsers only show them when the tab is in the background, and some require a service worker. The on-screen list and the sound still work. Sound starts after a click, which browsers require before Web Audio can play.
- This is not a medical or safety device. Missed detections and false alarms are expected.
- `@ultralytics/yolo` is AGPL-3.0. Shipping this app as a product can require you to comply with that license or to get an Ultralytics enterprise license.
