import { describe, it, expect } from 'vitest';
import {
  LANDMARK_INDEX,
  type HandLandmarks,
  type Landmark,
} from '../src/core/gesture/HandLandmarks';
import { DEFAULT_GESTURE_CONFIG } from '../src/core/gesture/gestureConfig';
import { classifyGesture } from '../src/core/gesture/semantics';

const PALM_Y = 0.5;

interface FingerOffsets {
  /** 负值表示指尖在手掌上方（伸直），正值表示收拢 */
  thumb: number;
  index: number;
  middle: number;
  ring: number;
  pinky: number;
}

function makeLandmarks(offsets: FingerOffsets): HandLandmarks {
  const landmarks: Landmark[] = new Array(21).fill(null).map(() => ({
    x: 0.5,
    y: PALM_Y,
    z: 0,
  }));

  landmarks[LANDMARK_INDEX.wrist] = { x: 0.5, y: PALM_Y + 0.2, z: 0 };
  landmarks[LANDMARK_INDEX.palmBase] = { x: 0.5, y: PALM_Y, z: 0 };
  landmarks[LANDMARK_INDEX.thumbTip] = { x: 0.38, y: PALM_Y + offsets.thumb, z: 0 };
  landmarks[LANDMARK_INDEX.indexTip] = { x: 0.5, y: PALM_Y + offsets.index, z: 0 };
  landmarks[LANDMARK_INDEX.middleTip] = { x: 0.5, y: PALM_Y + offsets.middle, z: 0 };
  landmarks[LANDMARK_INDEX.ringTip] = { x: 0.5, y: PALM_Y + offsets.ring, z: 0 };
  landmarks[LANDMARK_INDEX.pinkyTip] = { x: 0.5, y: PALM_Y + offsets.pinky, z: 0 };

  return landmarks;
}

const CURLLED = 0.05;
const EXTENDED = -0.3;

describe('classifyGesture', () => {
  it('recognizes an open palm', () => {
    const landmarks = makeLandmarks({
      thumb: EXTENDED,
      index: EXTENDED,
      middle: EXTENDED,
      ring: EXTENDED,
      pinky: EXTENDED,
    });

    expect(classifyGesture(landmarks, DEFAULT_GESTURE_CONFIG)).toBe('open');
  });

  it('recognizes a fist', () => {
    const landmarks = makeLandmarks({
      thumb: CURLLED,
      index: CURLLED,
      middle: CURLLED,
      ring: CURLLED,
      pinky: CURLLED,
    });

    expect(classifyGesture(landmarks, DEFAULT_GESTURE_CONFIG)).toBe('fist');
  });

  it('recognizes a single extended finger', () => {
    const landmarks = makeLandmarks({
      thumb: CURLLED,
      index: EXTENDED,
      middle: CURLLED,
      ring: CURLLED,
      pinky: CURLLED,
    });

    expect(classifyGesture(landmarks, DEFAULT_GESTURE_CONFIG)).toBe('one');
  });

  it('recognizes two extended fingers', () => {
    const landmarks = makeLandmarks({
      thumb: CURLLED,
      index: EXTENDED,
      middle: EXTENDED,
      ring: CURLLED,
      pinky: CURLLED,
    });

    expect(classifyGesture(landmarks, DEFAULT_GESTURE_CONFIG)).toBe('two');
  });

  it('recognizes three extended fingers', () => {
    const landmarks = makeLandmarks({
      thumb: CURLLED,
      index: EXTENDED,
      middle: EXTENDED,
      ring: EXTENDED,
      pinky: CURLLED,
    });

    expect(classifyGesture(landmarks, DEFAULT_GESTURE_CONFIG)).toBe('three');
  });

  it('recognizes four extended fingers with a tucked thumb', () => {
    const landmarks = makeLandmarks({
      thumb: CURLLED,
      index: EXTENDED,
      middle: EXTENDED,
      ring: EXTENDED,
      pinky: EXTENDED,
    });

    expect(classifyGesture(landmarks, DEFAULT_GESTURE_CONFIG)).toBe('four');
  });

  it('returns none for a landmark array of the wrong length', () => {
    const short = makeLandmarks({
      thumb: EXTENDED,
      index: EXTENDED,
      middle: EXTENDED,
      ring: EXTENDED,
      pinky: EXTENDED,
    }).slice(0, 10);

    expect(() => classifyGesture(short, DEFAULT_GESTURE_CONFIG)).not.toThrow();
    expect(classifyGesture(short, DEFAULT_GESTURE_CONFIG)).toBe('none');
  });

  it('does not report a fist when the thumb is still extended', () => {
    const landmarks = makeLandmarks({
      thumb: EXTENDED,
      index: CURLLED,
      middle: CURLLED,
      ring: CURLLED,
      pinky: CURLLED,
    });

    expect(classifyGesture(landmarks, DEFAULT_GESTURE_CONFIG)).not.toBe('fist');
  });
});