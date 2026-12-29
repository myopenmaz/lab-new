import './globals.css';
import PresenceBeacon from '../components/PresenceBeacon';
export const metadata={title:'Code Blue Library',description:'Code Blue Crew academic library',icons:{icon:'/code-blue-logo.jpg'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="ar" dir="rtl"><body><PresenceBeacon/>{children}</body></html>}
