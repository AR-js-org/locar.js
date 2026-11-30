# Updates

## `0.2.13` (2026-11-30)

- Fix iOS camera yaw changing when the device is rolled (#36) - thanks @darianwwu!
- Add `worldCoordsToEastNorth()` and `worldCoordsToLonLat()` methods to `locar`. These come in useful if we need to convert world coordinates back to geographical coordinates, e.g. if we implement keyboard controls for the camera in an AR app for testing purposes and wish to display the lat/lon as the camera moves.

## `0.2.12` (2026-09-16)

- Bugfix: use correct horizontal-to-vertical and vertical-to-horizontal field of view conversion.
- Re-emit `webcamstarted` event from `App`, with landscape-mode webcam dimensions added (type `WebcamLandscapeDimensionsDeterminedEvent`) in case other application components need to intercept this event, e.g. query the webcam feed dimensions.
- Add `dimensionsProvider` option to `App` to allow the screen/canvas dimensions to be provided externally. Defaults to `window.innerWidth` and `window.innerHeight`, however, width and height from another library, such as R3F's `Size` object, can be provided here.

## `0.2.11` (2026-09-06)

- Fix small issue with `syncFovWithWebcam()` which was changing the Three camera aspect unnecessarily; this is done automatically in R3F so we don't need to do it here.
- Fix issue which was calculating `origHfov` incorrectly in cases where the Three camera is provided.

## `0.2.10` (2026-09-06)

- Add new `syncFovWithWebcam()` method to `App` which obtains screen and webcam dimensions and calls `setActualFov()` (see 0.2.9 notes) to ensure the Three.js field of view/aspect is synced with the webcam FOV/aspect. See issue #35. This has been fixed for a while but this new method makes it easier to hook into this functionality from other libraries e.g. R3F/RDK. It is needed in an RDK or other R3F app which provides its own Three objects. It should be called on each frame if the orientation changes (landscape to portrait or v.v.)

## `0.2.9` (2026-09-05)

- Make `setActualFov()` in `App` public and rename to `matchFovToWebcam()`. 
Apps that use their own Three objects (e.g. R3F/RDK) will need to call this to ensure the Three fov/aspect matches the world currently visible through the webcam. See issue #35.
No changes needed for pure LocAR apps - this update simply exposes the functionality to external code.

## `0.2.8` (2026-09-01)

- Make `video` (the raw `HTMLVideoElement`) public in `Webcam` in case developers need to query the video dimensions.
- Remove redundant `THREE.Scene` in `Webcam`. This is not needed in 0.2.x.

## `0.2.7` (2026-08-07)

- Add new `createGeoLine()` method to `LocAR`. This allows a triangle-strip based polyline geometry to be created without creating a mesh or adding it to the scene. This is useful in `react-three-fiber`, for example, where we might wish to create our mesh by other means. Note that `addGeoLine()` now uses `createGeoLine()` internally.

## `0.2.6` (2026-08-06)

- Fix issues with raycasting when canvas is not positioned at (0,0).
- Allow object picking via raycasting to be used directly from the `App` object via the `objectsIntersected` event, which will fire when the ray from the camera to the mouse click position intersects one or more objects (i.e. the user clicks on an object)
- Allow existing three.js objects to be specified in the `App` options via the `threeObjects` option. This is useful if you have set up and configured your three.js objects elsewhere, such as `react-three-fiber`. Indeed, the primary aim is to make LocAR usage easier from React. Note that you cannot specify `cameraOptions` if you also specify `threeObjects`, as `cameraOptions` is intended for configuring your own three.js camera so the two are fundamentally incompatible.

## `0.2.5` (2026-07-29)

- Clean up the video stream of `Webcam` correctly via a new `dispose()` method (thanks @coopbri for suggesting this via RDK updates)
- Update various dependencies, but not `vite-plugin-dts` as version 5 appears to have many breaking changes. Patch the `brace-expansion` vulnerability to avoid having to upgrade for now.

## `0.2.3` (2026-06-24)

- Add `eastNorthToWorldCoords()` method to `LocAR` to convert eastings and northings to WebGL world coordinates, accounting for the original origin and the negation of `z`.

## `0.2.2` (2026-06-10)

- Return the `THREE.Mesh` created by `LocAR.addGeoLine()`, so that it can, for example, be added to a list of cached objects.

## `0.2.1` (2026-05-14)

- Ensure `THREE.PerspectiveCamera.updateProjectionMatrix()` is called in all scenarios when orientation changes.
- Build docs with `typedoc`.

## `0.2.0` (2026-05-13)

A significant new release with many new features.

**BREAKING CHANGES**:

- `LocationBased` class renamed `LocAR`.

Many other new features, including:

- A new `App` class easing the setup of a LocAR application. `App` will manage the initialisation of the three.js scene, camera and renderer as well as initialising the webcam feed. The tutorial and examples have been rewritten to use `App`. You can, if you wish, continue to manually set up the scene as you would have done in 0.1.x, though note the breaking change above.
- Webcam feed stretching issue in landscape mode fixed by adding a `video` element with CSS `object-fit` set to `cover`, rather than streaming the feed into a three.js texture.
- New `addGeoLine()` method of `LocAR` (formerly `LocationBased`), allowing the addition of polylines directly to the scene.
- Any generic `Projection` can be used for the projection, rather than enforced `SphMercProjection`.
- Smoothing factor now `0.2` by default; in tests this gives the best results.

## `0.1.9` (2026-04-20)

No new features, but updated dependencies.

## `0.1.8` (2025-12-11)

Improve smoothing behaviour, preventing artefacts in certain edge cases, thanks to [Fabian Frank](https://github.com/fabian247) !

## `0.1.7` (2025-12-02)

Full conversion to TypeScript, thanks to [Fabian Frank](https://github.com/fabian247)!

## `0.1.6` (2025-11-27).

Added option `orientationChangeThreshold` to `LocAR.DeviceOrientationControls` to define a minimal orientation change needed to trigger an update on the `object`. This helps to reduce jittering due to frequent and tiny updates of the device sensors. Thanks to [Fabian Frank](https://github.com/fabian247) for this!

## `0.1.5` (2025-11-26).

Added ability to add multiple event handlers to an event, and remove a given event handler with the `off()` method.

## `0.1.4` (2025-11-15).

Added `getLastKnownLocation() `method to `LocAR.LocationBased`, allowing retrieval of last known GPS location. Useful for example if you want to use fake GPS and retrieve the fake GPS location later.

## `0.1.2` (2025-10-31).

Added TypeScript types, closing [PR #14](https://github.com/AR-js-org/locar.js/issues/14).

## `0.1.1` (2025-10-11)

Allow inline styling of the iOS permission dialogs for device orientation, as well as providing a more iOS-native style by default (PR #22). Thanks to [Luigi Mannoni](https://github.com/luigimannoni-smartify) for this.

## `0.1.0` (2025-08-23). 

With significant improvements particularly on the iOS side, it's been decided to move up to an `0.1.0` release. Note that there are a few **breaking changes** with 0.1.0, particularly with initialising the `Webcam` and the `DeviceOrientationControls`. Please see the examples and the tutorial.

- Many iOS enhancements, thanks to [Darian Elias Weiß](https://github.com/darianwwu) through [PR #16](https://github.com/AR-js-org/locar.js/pull/16) which provides a range of enhancements providing fixes for sensor handling on iOS and consistency between iOS and Android.

- Improved event handling system giving developers more flexibility in error handling, fixing [issue #10](https://github.com/AR-js-org/locar.js/issues/10). 

## Older updates

- `0.0.12` (2025-05-25) - `DeviceOrientationControls` now takes `options` object which allows the specification of the `smoothingFactor`, like original AR.js.

- `0.0.11` (2025-04-19) - separated out A-Frame API into own package `locar-aframe` for greater modularity.
 
- `0.0.10` (2025-04-18) - added A-Frame components: `locar-webcam`, `locar-camera` and `locar-entity-place`, with the latter two more or less equivalent to the original AR.js `gps-new-camera` and `gps-new-entity-place` components but with some parameter changes.

- `0.0.9` (2025-04-12) - revised webcam API (**breaking change**). Now uses `LocAR.Webcam` rather than `LocAR.WebcamRenderer`. Different approach setting the `background` of the scene directly to the `THREE.VideoTexture` from the webcam. Docs and tutorial have been updated to match. This is an attempt to tackle the "stretched camera feed" issue from the main repo (#498).

- `0.0.8` (2025-03-24) - added iPad 13+ detection (issue #660 from [main AR.js repo](https://github.com/AR-js-org/AR.js)).

- `0.0.7` (2025-03-23) - added iOS enhancements and bugfixes from [main AR.js repo](https://github.com/AR-js-org/AR.js) including issues/PRs #657 and #659.
