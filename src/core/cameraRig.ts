import { PerspectiveCamera, Vector3 } from 'three';

export interface CameraPose {
  position: Vector3;
  target: Vector3;
  fov: number;
}

/**
 * A camera move writes a pose for a given time. An orbit is one move; a garden
 * fly-through is another (for example, sample a CatmullRomCurve3 at `time`).
 */
export type CameraMove = (time: number, progress: number, pose: CameraPose) => void;

/** Runs a CameraMove and layers the viewer's drag and wheel input on top of it. */
export class CameraRig {
  readonly camera = new PerspectiveCamera(32, 1, 0.1, 200);
  private readonly pose: CameraPose = { position: new Vector3(), target: new Vector3(), fov: 32 };
  private readonly offset = new Vector3();
  private move: CameraMove;
  private yaw = 0;
  private pitch = 0;
  private zoom = 1;

  constructor(move: CameraMove, element: HTMLElement) {
    this.move = move;
    element.addEventListener('pointerdown', (e) => element.setPointerCapture(e.pointerId));
    element.addEventListener('pointermove', (e) => {
      if (!element.hasPointerCapture(e.pointerId)) return;
      this.yaw -= e.movementX * 0.006;
      this.pitch = Math.min(0.9, Math.max(-0.6, this.pitch + e.movementY * 0.005));
    });
    element.addEventListener('dblclick', () => {
      this.yaw = this.pitch = 0;
      this.zoom = 1;
    });
    element.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom = Math.min(2, Math.max(0.45, this.zoom * Math.exp(e.deltaY * 0.001)));
      },
      { passive: false },
    );
  }

  setMove(move: CameraMove) {
    this.move = move;
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
  }

  update(time: number, progress: number) {
    this.move(time, progress, this.pose);
    const { position, target, fov } = this.pose;
    const o = this.offset.subVectors(position, target);
    const radius = o.length() * this.zoom;
    const yaw = Math.atan2(o.x, o.z) + this.yaw;
    const pitch = Math.min(1.45, Math.max(-1.2, Math.asin(o.y / o.length()) + this.pitch));
    this.camera.position.set(
      target.x + radius * Math.cos(pitch) * Math.sin(yaw),
      target.y + radius * Math.sin(pitch),
      target.z + radius * Math.cos(pitch) * Math.cos(yaw),
    );
    this.camera.fov = fov;
    this.camera.lookAt(target);
    this.camera.updateProjectionMatrix();
  }
}
