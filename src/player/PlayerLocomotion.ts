import * as THREE from 'three';
import * as xb from 'xrblocks';
import {PlayerPoseMode} from '../types.ts';

const STANDING_EYE_Y = 1.60;
const CROUCH_EYE_Y = 1.00;
const JUMP_VELOCITY = 3.85;
const GRAVITY = 9.81;

const _lookMat = new THREE.Matrix4();
const _targetQuat = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

export class PlayerLocomotion {
  private pose: PlayerPoseMode = 'standing';
  private isCrouching = false;
  private isHoldingCtrl = false;
  private jumpOffset = 0;
  private velY = 0;
  private currentEyeY = STANDING_EYE_Y;

  private sitTransition = 0;
  private seatWorldPos = new THREE.Vector3();
  private seatLookTarget = new THREE.Vector3();
  private preSitPos = new THREE.Vector3(0, STANDING_EYE_Y, 0);
  private hasInitialSitLook = false;

  constructor(private onPoseChanged?: (pose: PlayerPoseMode) => void) {}

  getPose(): PlayerPoseMode {
    return this.pose;
  }

  private setPose(next: PlayerPoseMode) {
    if (this.pose === next) return;
    this.pose = next;
    this.onPoseChanged?.(next);
  }

  toggleCrouch() {
    if (this.pose === 'sitting') {
      this.standUp();
    }
    this.isCrouching = !this.isCrouching;
    this.setPose(this.isCrouching ? 'crouching' : 'standing');
  }

  jump() {
    if (this.pose === 'sitting') {
      this.standUp();
      return;
    }
    if (this.jumpOffset <= 0.02) {
      this.velY = JUMP_VELOCITY;
    }
  }

  sitAt(seatPos: THREE.Vector3, lookTarget: THREE.Vector3) {
    const camera = xb.core.camera;
    if (this.pose !== 'sitting') {
      this.preSitPos.copy(camera.position);
      this.preSitPos.y = STANDING_EYE_Y;
    }
    this.isCrouching = false;
    this.jumpOffset = 0;
    this.velY = 0;
    this.seatWorldPos.copy(seatPos);
    this.seatLookTarget.copy(lookTarget);
    this.sitTransition = 0;
    this.hasInitialSitLook = false;
    this.setPose('sitting');
  }

  standUp() {
    if (this.pose !== 'sitting') return;
    const camera = xb.core.camera;
    camera.position.set(this.preSitPos.x, STANDING_EYE_Y, this.preSitPos.z);
    this.currentEyeY = STANDING_EYE_Y;
    this.isCrouching = false;
    this.setPose('standing');
  }

  handleKeyDown(code: string) {
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

    if (code === 'KeyC') {
      this.toggleCrouch();
    } else if (code === 'ControlLeft' || code === 'ControlRight') {
      if (!this.isHoldingCtrl) {
        this.isHoldingCtrl = true;
        if (this.pose === 'sitting') this.standUp();
        this.isCrouching = true;
        this.setPose('crouching');
      }
    } else if (code === 'Space') {
      this.jump();
    } else if (
      this.pose === 'sitting' &&
      (code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD')
    ) {
      this.standUp();
    }
  }

  handleKeyUp(code: string) {
    if (code === 'ControlLeft' || code === 'ControlRight') {
      this.isHoldingCtrl = false;
      if (this.pose === 'crouching') {
        this.isCrouching = false;
        this.setPose('standing');
      }
    }
  }

  update(dt: number, isARMode: boolean) {
    const renderer = xb.core.renderer as THREE.WebGLRenderer;
    const isPresentingXR = Boolean(renderer?.xr?.isPresenting);
    if (isPresentingXR) return;

    const camera = xb.core.camera;

    if (this.pose === 'sitting') {
      // Smoothly position camera on the chair cushion facing the tree & fireplace
      const lerpAlpha = Math.min(1, dt * 7.5);
      camera.position.lerp(this.seatWorldPos, lerpAlpha);
      if (!this.hasInitialSitLook) {
        this.sitTransition += dt * 4.0;
        _lookMat.lookAt(camera.position, this.seatLookTarget, _up);
        _targetQuat.setFromRotationMatrix(_lookMat);
        camera.quaternion.slerp(_targetQuat, Math.min(1, dt * 8));
        if (this.sitTransition >= 0.9) {
          this.hasInitialSitLook = true;
        }
      }
      return;
    }

    // Crouch smooth eye-height transition
    const targetBaseY = this.isCrouching ? CROUCH_EYE_Y : STANDING_EYE_Y;
    this.currentEyeY += (targetBaseY - this.currentEyeY) * Math.min(1, dt * 11);

    // Jump vertical arc
    if (this.jumpOffset > 0 || this.velY > 0) {
      this.jumpOffset += this.velY * dt;
      this.velY -= GRAVITY * dt;
      if (this.jumpOffset <= 0) {
        this.jumpOffset = 0;
        this.velY = 0;
      }
    }

    camera.position.y = this.currentEyeY + this.jumpOffset;

    // Keep player inside cozy cabin walls when not in AR passthrough
    if (!isARMode) {
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, -3.05, 3.15);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, -2.35, 2.55);
    }
  }
}
