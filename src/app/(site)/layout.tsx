import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import { PageTransitionProvider } from "@/components/motion/PageTransition";

export default function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PageTransitionProvider>
      <Header />
      <main id="main">{children}</main>
      <Footer />
    </PageTransitionProvider>
  );
}
