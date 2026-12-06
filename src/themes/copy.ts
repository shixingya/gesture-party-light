import type { SceneId } from '../types';
import { DEFAULT_NAMES } from './templates';

export interface TemplateVars {
  name1: string;
  name2: string;
}

/** 婚礼标题在缺少第二位新人时的降级写法 */
const WEDDING_PAIR = /\{name1\}\s*&\s*\{name2\}\s*百年好合/g;

/** 成对称呼（主标题 / 副标题）：缺少第二位新人时降级为单人称呼 */
const NAME_PAIR = /\{name1\}\s*(?:&|与|和|、|,|，)\s*\{name2\}/g;

/**
 * 把文案模板中的占位符替换为实际姓名。
 *
 * - `{name1}` / `{name2}` 会被替换，未知占位符原样保留。
 * - 婚礼标题在缺少第二位新人时降级为「祝 {name1} 新婚快乐」。
 * - 替换后产生的多余空格会被折叠。
 */
export function fillTemplate(template: string, vars: TemplateVars): string {
  const name1 = vars.name1.trim();
  const name2 = vars.name2.trim();

  let text = template;
  if (!name2) {
    text = text.replace(WEDDING_PAIR, '{name1} 新婚快乐');
    text = text.replace(NAME_PAIR, '{name1}');
  }

  text = text.replace(/\{name1\}/g, name1).replace(/\{name2\}/g, name2);
  return text.replace(/[ \t]{2,}/g, ' ').trim();
}

/**
 * 解析实际使用的姓名。
 *
 * - 主角姓名留空时用场景默认名（作为占位提示）。
 * - 第二位新人留空时保持空字符串，不编造占位姓名；
 *   成对称呼由 `fillTemplate` 降级为单人称呼。
 */
export function resolveNames(vars: TemplateVars, sceneId: SceneId): TemplateVars {
  const name1 = vars.name1.trim();
  const name2 = vars.name2.trim();
  return {
    name1: name1 || DEFAULT_NAMES[sceneId].name1,
    name2,
  };
}