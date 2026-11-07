/**
 * ISP 识别服务测试
 * 覆盖 ASN 优先判定与「名称子串误判」回归用例。
 */

import { describe, expect, it } from 'vitest';
import { identifyISP } from '../services/isp';

describe('identifyISP', () => {
  describe('中国大陆运营商', () => {
    it('应按 ASN 识别中国电信', () => {
      expect(identifyISP('Some Unknown Org', 4134).name).toBe('中国电信');
    });

    it('应按 chinanet 名称识别中国电信', () => {
      expect(identifyISP('CHINANET-BACKBONE', 0).name).toBe('中国电信');
    });

    it('应按 ASN 识别中国联通', () => {
      expect(identifyISP('China Unicom Beijing', 4837).name).toBe('中国联通');
    });

    it('应按 ASN 识别中国移动', () => {
      expect(identifyISP('CMNET', 9808).name).toBe('中国移动');
    });

    it('应识别中国广电', () => {
      expect(identifyISP('China Broadnet', 0).name).toBe('中国广电');
    });

    it('应识别中国教育网', () => {
      expect(identifyISP('CERNET', 0).name).toBe('中国教育网');
    });
  });

  describe('不应被通用词误判', () => {
    it('British Telecom 不应被判为中国电信', () => {
      expect(identifyISP('British Telecommunications PLC', 0).name).not.toBe('中国电信');
    });

    it('Telecom Italia 不应被判为中国电信', () => {
      expect(identifyISP('Telecom Italia Sparkle', 0).name).not.toBe('中国电信');
    });

    it('海外 Cable 运营商不应被判为中国广电', () => {
      expect(identifyISP('Comcast Cable Communications', 0).name).not.toBe('中国广电');
    });

    it('未命中规则时返回原始组织名', () => {
      const result = identifyISP('Example Hosting Ltd', 0);
      expect(result.name).toBe('Example Hosting Ltd');
      expect(result.color).toBe('#555555');
    });
  });

  describe('境外与云厂商', () => {
    it('应区分 Google 与 Google Cloud', () => {
      expect(identifyISP('Google LLC', 0).name).toBe('Google');
      expect(identifyISP('Google Cloud Platform', 0).name).toBe('Google Cloud');
    });

    it('应识别 Cloudflare WARP', () => {
      expect(identifyISP('Cloudflare, Inc.', 0).name).toBe('Cloudflare WARP');
    });

    it('应识别 AWS 与 Azure', () => {
      expect(identifyISP('Amazon.com, Inc.', 0).name).toBe('AWS');
      expect(identifyISP('Microsoft Corporation', 0).name).toBe('Microsoft Azure');
    });
  });

  it('空组织名应回退为「未知网络」', () => {
    expect(identifyISP('', 0).name).toBe('未知网络');
  });
});
