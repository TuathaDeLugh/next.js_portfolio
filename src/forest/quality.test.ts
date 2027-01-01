import { describe, expect, it } from 'vitest';
import { qualityFor } from './quality';

const big = { small: false };
describe('how much there is to see', () => {
  it('is rich only on a card that is known to be fast', () => {
    for (const chip of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA GeForce GTX 980, or similar', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti Direct3D11)', 'ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11)', 'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)']) expect(qualityFor(chip, big), chip).toBe('rich');
    for (const chip of ['ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11)', 'ANGLE (Intel, Intel(R) UHD Graphics 770 (0x0000A780) Direct3D11)', 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11)', 'Apple GPU', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1)', 'Google SwiftShader', 'Mali-G78', '']) expect(qualityFor(chip, big), chip).toBe('plain');
  });
  it('is plain on a phone, and does what a check asks for', () => {
    expect(qualityFor('NVIDIA GeForce RTX 4090', { small: true })).toBe('plain');
    expect(qualityFor('Mali-G78', { small: false, asked: 'rich' })).toBe('rich');
    expect(qualityFor('NVIDIA GeForce RTX 4090', { small: false, asked: 'plain' })).toBe('plain');
    expect(qualityFor('NVIDIA GeForce RTX 4090', { small: false, asked: 'anything' })).toBe('rich');
  });
});
