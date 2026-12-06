export interface TemplateVars {
  name1: string;
  name2: string;
}

/** 婚礼标题在缺少第二位新人时的降级写法 */
const WEDDING_PAIR = /\{name1\}\s*&\s*\{name2\}\s*百年好合/g;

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
  }

  text = text.replace(/\{name1\}/g, name1).replace(/\{name2\}/g, name2);
  return text.replace(/[ \t]{2,}/g, ' ').trim();
}