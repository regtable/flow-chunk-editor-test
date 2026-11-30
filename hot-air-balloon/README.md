# Hot-air balloon asset lab

Standalone test scene. Production Copper Corner and the existing fleet are not modified.

## Included

- `hot-air-balloon-editable.blend`: new editable basket, burner, blower fan, 24 fabric gores and seam tapes. Scrub frames 1–440 to inspect flat → side inflation → upright. Original Blender files are not overwritten.
- `balloon.glb`: ~2.3 MB; upright model plus Collapsed and SideInflated morph targets; ~31,000 triangles.
- `flight.mjs`: deterministic lifecycle and parachute/fragment physics contract, independent of rendering.
- `balloon.mjs`: Three.js asset controller and test fire-engine responder.
- `effects.mjs`: bounded flame, smoke and water particle pools, no texture downloads or fluid solver.
- `lab.mjs`: mobile/PC test UI, walk/orbit, boarding, parachute steering, auto cycle and manual fire tests.

Inflation is authored morph animation, with procedural fabric motion. Flame/smoke are browser particle effects, not a baked Mantaflow fluid volume. Fragments and parachute descent use gravity. Flight is a controlled town circuit rather than an aerodynamics solver. Crash targets are selected from the supplied roof/road definitions. The lab's block buildings are references, not copies of the production town. The test responder uses a copy of the existing pump model with its own route controller; main-scene incident routing remains a separate integration step.

## Lifecycle

Collapsed (14 s idle auto-launch) → inflate (18 s) → ascend (12 s) → circuit (58 s/lap). With rider aboard, continue circling until parachute exit, with a 12% fault chance per completed lap. Without rider, schedule fire and a procedural roof/road crash. After impact: either collapse or separate into burning fabric gores, dispatch the pump, spray water, extinguish, reset and return engine to bay. An impact auto-releases any remaining rider to a parachute so the camera cannot remain trapped in the wreck.

Controls: mouse/touch drag for orbit/look, WASD or mobile arrows for walking/parachute steering, B to board while beside the grounded basket, P or the Parachute button to exit. No jump requirement. No autoplay audio and no paid SDK calls.

## Test

`node output/hot-air-balloon/test.mjs` from the workspace. Uses the existing local Three.js test dependency. Validates real exported morphs and finite vertices, occupied/unoccupied lifecycles, 120 crash surfaces, parachute landing, engine response/extinguishing/reset/return and disposal.

## Future main-scene integration

Inject the host THREE and GLTFLoader, host scene, actual launch pad and actual roof/road definitions. Bridge the returned rider/parachute position into the existing player controller. Route `dispatch` incident events into the production fleet via an incident-target adapter rather than a second competing fleet. Do not change existing fire-dispatch behaviour or room geometry to integrate this asset.
