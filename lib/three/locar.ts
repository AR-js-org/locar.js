import SphMercProjection from "./sphmerc-projection";
import EventEmitter from "./event-emitter";
import * as THREE from "three";
import type { LonLat, Projection, ServerLogger, GpsOptions } from '../types/locar';



/** The main engine class for the LocAR.js system. 
 * Can be obtained either via App.start() - which resolves with a LocAR object - or on its own.
 * If you use this class without App, you must set up the three.js scene yourself, as you did with locar.js 0.1.x.
 */
class LocAR extends EventEmitter {
  scene: THREE.Scene;
  camera: THREE.Camera;
  #proj: Projection;
  #lastCoords: LonLat | null;
  #gpsMinDistance: number;
  #gpsMinAccuracy: number;
  #watchPositionId: number | null;
  #initialPosition: [number, number] | null;
  #gpsCount: number;
  #session: number;
  #serverLogger: ServerLogger | null;

  /**
   * @param {THREE.Scene} scene - The Three.js scene to use.
   * @param {THREE.Camera} camera - The Three.js camera to use. Should usually
   * be a THREE.PerspectiveCamera.
   * @param {Object} options - Initialisation options for the GPS; see
   * setGpsOptions() below.
   * @param {Object} serverLogger - an object which can optionally log GPS position to a server for debugging. null by default, so no logging will be done. This object should implement a sendData() method to send data (2nd arg) to a given endpoint (1st arg). Please see source code for details. Ensure you comply with privacy laws (GDPR or equivalent) if implementing this.
   */
  constructor(
    scene: THREE.Scene,
    camera: THREE.Camera,
    options: GpsOptions = {},
    serverLogger: ServerLogger | null = null,
    projection: Projection = new SphMercProjection()
  ) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.#proj = projection;
    this.#lastCoords = null;
    this.#gpsMinDistance = 0;
    this.#gpsMinAccuracy = 100;
    this.#watchPositionId = null;
    this.setGpsOptions(options);
    this.#initialPosition = null;
    this.#gpsCount = 0;
    this.#session = 0;
    this.#serverLogger = serverLogger;
  }

  /**
   * Set the projection to use.
   * @param {Object} any object which includes a project() method
   * taking longitude and latitude as arguments and returning an array
   * containing easting and northing.
   */

  setProjection(proj: Projection) {
    this.#proj = proj;
  }

  /**
   * Set the GPS options.
   * @param {Object} object containing gpsMinDistance and/or gpsMinAccuracy
   * properties. The former specifies the number of metres which the device
   * must move to process a new GPS reading, and the latter specifies the
   * minimum accuracy, in metres, for a GPS reading to be counted.
   */
  setGpsOptions(options: GpsOptions = {}) {
    if (options.gpsMinDistance !== undefined) {
      this.#gpsMinDistance = options.gpsMinDistance;
    }
    if (options.gpsMinAccuracy !== undefined) {
      this.#gpsMinAccuracy = options.gpsMinAccuracy;
    }
  }

  /**
   * Start the GPS on a real device
   * @return {boolean} code indicating whether the GPS was started successfully.
   * GPS errors can be handled by handling the gpserror event.
   */
  async startGps() {
    if (this.#serverLogger) {
      const response = await this.#serverLogger.sendData("/gps/start", {
        gpsMinDistance: this.#gpsMinDistance,
        gpsMinAccuracy: this.#gpsMinAccuracy,
      });
      const json = await response.json();
      this.#session = json.session;
    }
    if (this.#watchPositionId === null) {
      this.#watchPositionId = navigator.geolocation.watchPosition(
        (position) => {
          this.#gpsReceived(position);
        },
        (error) => {
          /**
           * GPS error event.
           * @event LocAR#gpserror
           * @param {Object} error - the Geolocation API error object.
           */
          this.emit("gpserror", error);
        },
        {
          enableHighAccuracy: true,
        },
      );
      return true;
    }
    return false;
  }

  /**
   * Stop the GPS on a real device
   * @return {boolean} true if the GPS was stopped, false if it could not be
   * stopped (i.e. it was never started).
   */
  stopGps() {
    if (this.#watchPositionId !== null) {
      navigator.geolocation.clearWatch(this.#watchPositionId);
      this.#watchPositionId = null;
      return true;
    }
    return false;
  }

  /**
   * Send a fake GPS signal. Useful for testing on a desktop or laptop.
   * @param {number} lon - The longitude.
   * @param {number} lat - The latitude.
   * @param {number} elev - The elevation in metres. (optional, set to null
   * for no elevation).
   * @param {number} acc - The accuracy of the GPS reading in metres. May be
   * ignored if lower than the specified minimum accuracy.
   */
  fakeGps(
    lon: number,
    lat: number,
    elev: number | null = null,
    acc: number = 0,
  ) {
    if (elev !== null) {
      this.setElevation(elev);
    }

    this.#gpsReceived({
      coords: {
        longitude: lon,
        latitude: lat,
        accuracy: acc,
      },
    } as GeolocationPosition);
  }

  /**
   * Convert longitude and latitude to three.js/WebGL world coordinates.
   * Uses the specified projection, and negates the northing (in typical
   * projections, northings increase northwards, but in the WebGL coordinate
   * system, we face negative z if the camera is at the origin with default
   * rotation).
   * Must not be called until an initial position is determined.
   * @param {number} lon - The longitude.
   * @param {number} lat - The latitude.
   * @return {Array} a two member array containing the WebGL x and z coordinates
   */
  lonLatToWorldCoords(lon: number, lat: number) {
    const projectedPos = this.#proj.project(lon, lat);
    return this.eastNorthToWorldCoords(projectedPos);
  }

   /**
   * Convert three.js/WebGL world coordinates to east/north.
   * Uses the specified projection, and negates the northing (in typical
   * projections, northings increase northwards, but in the WebGL coordinate
   * system, we face negative z if the camera is at the origin with default
   * rotation).
   * Must not be called until an initial position is determined.
   * @param {number} worldX - world x coordinate.
   * @param {number} worldZ - world z coordinate.
   * @return {Array} a two member array containing the longitude and latitude.
   */
  worldCoordsToLonLat(worldX: number, worldZ: number) : [number, number] {
    const eastNorth = this.worldCoordsToEastNorth([worldX, worldZ]);
    return this.#proj.unproject(eastNorth);
  }

  /**
  * Convert projected east/north coordinates to three.js/WebGL world coordinates.
  * Negates the northing (in typical projections, northings increase northwards,
  * but in the WebGL coordinate system, we face negative z if the camera is at 
  * the origin with default rotation).
  * Must not be called until an initial position is determined.
  * It is assumed that the projected position is in the correct projection - no check
  * for this is made.
  * @param {Array} projectedPos - the projected position.
  * @return {Array} a two member array containing the WebGL x and z coordinates
  */
  eastNorthToWorldCoords(projectedPos: [number, number]): [number, number] {
    if (this.#initialPosition) {
      projectedPos[0] -= this.#initialPosition[0];
      projectedPos[1] -= this.#initialPosition[1];
    } else {
      throw "No initial position determined";
    }
    return [projectedPos[0], -projectedPos[1]];
  }

  /**
  * Convert three.js/WebGL world coordinates to projected eastings/northings.
  * Negates the northing (in typical projections, northings increase northwards,
  * but in the WebGL coordinate system, we face negative z if the camera is at 
  * the origin with default rotation).
  * Must not be called until an initial position is determined.
  * It is assumed that the projected position is in the correct projection - no check
  * for this is made.
  * @param {Array} worldXZ - array containing the world x and z coordinates
  * @return {Array} a two member array containing the easting and northing
  */
  worldCoordsToEastNorth(worldXZ: [number, number]): [number, number] {
    worldXZ[1] = -worldXZ[1];
    if (this.#initialPosition) {
      worldXZ[0] += this.#initialPosition[0];
      worldXZ[1] += this.#initialPosition[1];
    } else {
      throw "No initial position determined";
    }
    return [worldXZ[0], worldXZ[1]];
  }

  /**
   * Add a new AR object at a given latitude, longitude and elevation.
   * @param {THREE.Mesh} object the object
   * @param {number} lon - the longitude.
   * @param {number} lat - the latitude.
   * @param {number} elev - the elevation in metres
   * (if not specified, 0 is assigned)
   * @param {Object} properties - properties describing the object (for example,
   * the contents of the GeoJSON properties field).
   */
  add(
    object: THREE.Object3D,
    lon: number,
    lat: number,
    elev?: number | undefined,
    properties: Record<string, any> = {},
  ) {
    (object as any).properties = properties;
    this.#setWorldPosition(object, lon, lat, elev || 0);
    this.scene.add(object);
    this.#serverLogger?.sendData("/object/new", {
      position: object.position,
      x: object.position.x,
      z: object.position.z,
      session: this.#session,
      properties,
    });
  }

  /**
   * Add a new triangle-strip based polyline to LocAR, defined by an array of points.
   * Each point is a three-member array contaning longitude, latitude and optional altitude.
   * @param {Array<[number, number, number?]>} points - the array of points
   * @param {THREE.Material} material - the material to use
   * @param {number} lineWidth - line width in world units (default 1)
   * @return {THREE.Mesh} - mesh containing the polyline
   */
  addGeoLine(
    points: Array<[number, number, number?]>,
    material: THREE.Material,
    lineWidth: number = 1
  ): THREE.Mesh {
    const geom = this.createGeoLine(points, lineWidth);
    material.setValues({ side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(geom, material);
    this.scene.add(mesh);
    return mesh;
  }

  /**
   * Create a new triangle-strip based polyline geometry, defined by an array of points.
   * Each point is a three-member array contaning longitude, latitude and optional altitude.
   * This method simply projects the coordinates and creates the geometry, it does not create a mesh.
   * @param {Array<[number, number, number?]>} points - the array of points
   * @param {number} lineWidth - line width in world units (default 1)
   * @return {THREE.BufferGeometry} - the created geometry
   */
  createGeoLine(
    points: Array<[number, number, number?]>,
    lineWidth: number = 1
  ): THREE.BufferGeometry {
    const projectedLine: THREE.Vector3[] = points.map((point => {
      const [x, z] = this.lonLatToWorldCoords(point[0], point[1]);
      return new THREE.Vector3(x, point[2] || 0, z);
    }));
    return this.#makeWayGeom(projectedLine, lineWidth);
  }

  #makeWayGeom(vertices: THREE.Vector3[], width: number) {
    let dx, dz, dy, len, dxperp = 0, dzperp = 0, nextVtxProvisional: Array<number> = [], thisVtxProvisional;
    const k = vertices.length - 1;
    const realVertices = [];
    for (let i = 0; i < k; i++) {
      dx = vertices[i + 1].x - vertices[i].x;
      dz = vertices[i + 1].z - vertices[i].z;
      dy = vertices[i + 1].y - vertices[i].y;
      len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      dxperp = -(dz * (width / 2)) / len;
      dzperp = dx * (width / 2) / len;
      thisVtxProvisional = [
        vertices[i].x - dxperp,
        vertices[i].y,
        vertices[i].z - dzperp,
        vertices[i].x + dxperp,
        vertices[i].y,
        vertices[i].z + dzperp,
      ];
      if (i > 0) {
        // Ensure the vertex positions are influenced not just by this 
        // segment but also the previous segment
        thisVtxProvisional.forEach((vtx, j) => {
          vtx = (vtx + nextVtxProvisional[j]) / 2;
        });
      }
      realVertices.push(...thisVtxProvisional);
      nextVtxProvisional = [
        vertices[i + 1].x - dxperp,
        vertices[i + 1].y,
        vertices[i + 1].z - dzperp,
        vertices[i + 1].x + dxperp,
        vertices[i + 1].y,
        vertices[i + 1].z + dzperp,
      ];
    }
    realVertices.push(vertices[k].x - dxperp);
    realVertices.push(vertices[k].y);
    realVertices.push(vertices[k].z - dzperp);
    realVertices.push(vertices[k].x + dxperp);
    realVertices.push(vertices[k].y);
    realVertices.push(vertices[k].z + dzperp);

    let indices = [];
    for (let i = 0; i < k; i++) {
      indices.push(i * 2, i * 2 + 1, i * 2 + 2);
      indices.push(i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }

    let geom = new THREE.BufferGeometry();
    let bufVertices = new Float32Array(realVertices);
    geom.setIndex(indices);
    geom.setAttribute('position', new THREE.BufferAttribute(bufVertices, 3));
    geom.computeBoundingBox();
    return geom;
  }

  #setWorldPosition(
    object: THREE.Object3D,
    lon: number,
    lat: number,
    elev?: number,
  ) {
    const worldCoords = this.lonLatToWorldCoords(lon, lat);
    if (elev !== undefined) {
      object.position.y = elev;
    }
    [object.position.x, object.position.z] = worldCoords;
  }

  /**
   * Set the elevation (y coordinate) of the camera.
   * @param {number} elev - the elevation in metres.
   */
  setElevation(elev: number) {
    this.camera.position.y = elev;
  }

  #setWorldOrigin(lon: number, lat: number) {
    this.#initialPosition = this.#proj.project(lon, lat);
  }

  #gpsReceived(position: GeolocationPosition) {
    let distMoved = Number.MAX_VALUE;
    this.#gpsCount++;
    this.#serverLogger?.sendData("/gps/new", {
      gpsCount: this.#gpsCount,
      lat: position.coords.latitude,
      lon: position.coords.longitude,
      acc: position.coords.accuracy,
      session: this.#session,
    });
    if (position.coords.accuracy <= this.#gpsMinAccuracy) {
      if (this.#lastCoords === null) {
        this.#lastCoords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
      } else {
        distMoved = LocAR.haversineDist(this.#lastCoords, position.coords);
      }
      if (distMoved >= this.#gpsMinDistance) {
        this.#lastCoords.longitude = position.coords.longitude;
        this.#lastCoords.latitude = position.coords.latitude;

        if (!this.#initialPosition) {
          this.#setWorldOrigin(
            position.coords.longitude,
            position.coords.latitude,
          );
          this.#serverLogger?.sendData("/worldorigin/new", {
            gpsCount: this.#gpsCount,
            lat: position.coords.latitude,
            lon: position.coords.longitude,
            session: this.#session,
            initialPosition: this.#initialPosition,
          });
        }

        this.#setWorldPosition(
          this.camera,
          position.coords.longitude,
          position.coords.latitude,
        );

        this.#serverLogger?.sendData("/gps/accepted", {
          gpsCount: this.#gpsCount,
          cameraX: this.camera.position.x,
          cameraZ: this.camera.position.z,
          session: this.#session,
          distMoved,
        });

        /**
         * GPS update event.
         * @event LocAR#gpsupdate
         * @param {object} event object containing 'position' -the Geolocation API position object and 'distMoved' - the distance moved in metres since the last GPS update.
         */
        this.emit("gpsupdate", { position, distMoved });
      }
    }
  }

  /**
   * Calculate haversine distance between two lat/lon pairs.
   *
   * Taken from original A-Frame AR.js location-based components
   */
  static haversineDist(src: LonLat, dest: LonLat) {
    const dlongitude = THREE.MathUtils.degToRad(dest.longitude - src.longitude);
    const dlatitude = THREE.MathUtils.degToRad(dest.latitude - src.latitude);

    const a =
      Math.sin(dlatitude / 2) * Math.sin(dlatitude / 2) +
      Math.cos(THREE.MathUtils.degToRad(src.latitude)) *
      Math.cos(THREE.MathUtils.degToRad(dest.latitude)) *
      (Math.sin(dlongitude / 2) * Math.sin(dlongitude / 2));
    const angle = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return angle * 6371000;
  }

  /**
   * Obtain the last known GPS location.
   *
   * @return {Object} object containing latitude and longitude fields, or null if no previous GPS location.
   */
  getLastKnownLocation() {
    return this.#lastCoords;
  }

  /**
   * Accurate hfov -> vfov coversion.
   * @param {number} hfov The horizontal field of view in degrees
   * @param {number} aspect The aspect ratio
   * @returns {number} The vertical field of view in degrees
   * See https://wojtsterna.com/2024/01/09/field-of-view-horizontal-and-vertical-conversion/
   */
  static htov(hfov: number, aspect: number) {
    return this.fovScale(hfov, 1 / aspect);
  }

  /**
   * Accurate vfov -> hfov coversion.
   * @param {number} vfov The vertical field of view in degrees
   * @param {number} aspect The aspect ratio
   * @returns {number} The horizontal field of view in degrees
   * See https://wojtsterna.com/2024/01/09/field-of-view-horizontal-and-vertical-conversion/
   */
  static vtoh(vfov: number, aspect: number) {
    return this.fovScale(vfov, aspect);
  }

  /**
   * Scale a fov angle correctly according to changes in e.g. screen width or height
   * @param {number} origAngleDeg The original angle in degrees
   * @param {number} ratioOfFinalToOriginalDistances ratio of the final screen dimension to the original screen dimension
   * @returns {number} The correctly scaled angle
   * See https://wojtsterna.com/2024/01/09/field-of-view-horizontal-and-vertical-conversion/
   */
  static fovScale(origAngleDeg: number, ratioOfFinalToOriginalDistances: number) {
    return 2 * Math.atan(ratioOfFinalToOriginalDistances * Math.tan((Math.PI / 180) * (origAngleDeg / 2))) * (180 / Math.PI);
  }

}

export default LocAR;


