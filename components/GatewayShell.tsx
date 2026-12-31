import Image from 'next/image';
import type {ReactNode} from 'react';

/**
 * Shared gateway shell for the student login, team login, forced password
 * change and maintenance states. Owns the logo/brand/card/portal-switch/note
 * layout so each portal only renders its own content (form, message, action).
 */
export default function GatewayShell({brandTitle,brandSubtitle,note,switchHref,switchLabel,children}:{
  brandTitle:string;
  brandSubtitle?:string;
  note?:string;
  switchHref?:string;
  switchLabel?:string;
  children:ReactNode;
}){
  return <div className="gateway-page"><div className="gateway-card">
    <Image src="/code-blue-logo.jpg" alt="Code Blue Crew" width={112} height={112} priority/>
    <div className="gateway-brand"><h1>{brandTitle}</h1>{brandSubtitle&&<p>{brandSubtitle}</p>}</div>
    {children}
    {switchHref&&switchLabel&&<a className="portal-switch-link" href={switchHref}>{switchLabel}</a>}
    {note&&<div className="gateway-note">{note}</div>}
  </div></div>;
}
