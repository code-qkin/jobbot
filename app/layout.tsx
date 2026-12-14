import './globals.css';
export const metadata = { title: 'Jobbot — Your next chapter', description: 'Private career and work workspace' };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
