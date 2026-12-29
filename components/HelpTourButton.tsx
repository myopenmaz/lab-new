'use client';

import Icon from './Icon';

export default function HelpTourButton(){
  return <button
    type="button"
    className="icon-button help-tour-button"
    aria-label="دليل الاستخدام"
    title="دليل الاستخدام"
    onClick={()=>window.dispatchEvent(new Event('cbc:open-help-tour'))}
  ><Icon name="help"/></button>;
}
