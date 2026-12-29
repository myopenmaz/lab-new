import SocialIcon from './SocialIcon';

type Platform='instagram'|'facebook'|'youtube'|'telegram'|'whatsapp';
type Settings=Partial<Record<`${Platform}_url`,string|null>>;

const platforms:{name:Platform;label:string}[]=[
  {name:'instagram',label:'Instagram'},
  {name:'facebook',label:'Facebook'},
  {name:'youtube',label:'YouTube'},
  {name:'telegram',label:'Telegram'},
  {name:'whatsapp',label:'WhatsApp'}
];

function externalUrl(value:string|null|undefined){
  if(!value)return null;
  try{
    const url=new URL(value.trim());
    return url.protocol==='https:'||url.protocol==='http:'?url.href:null;
  }catch{return null;}
}

export default function StudentSocialLinks({settings}:{settings:Settings}){
  const links=platforms.flatMap(platform=>{
    const href=externalUrl(settings[`${platform.name}_url`]);
    return href?[{...platform,href}]:[];
  });
  if(!links.length)return null;
  return <nav className="student-social-bar" aria-label="منصات Code Blue Crew">
    <b>تابع CBC</b>
    <div className="student-social-icons">{links.map(link=><a key={link.name} href={link.href} target="_blank" rel="noopener noreferrer" aria-label={`Code Blue Crew على ${link.label}`} title={link.label}>
      <SocialIcon name={link.name} size={21}/>
    </a>)}</div>
  </nav>;
}
