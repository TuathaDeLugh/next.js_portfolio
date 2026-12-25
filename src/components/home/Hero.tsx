import Image from "next/image";
import Link from "next/link";
import styles from "./Hero.module.css";

/** The name stands behind the portrait, one word on each side of it. */
export default function Hero() {
  return (
    <section className={styles.hero}>
      <div className={`${styles.stage} bg-brand text-white`}>
        <h1 className={styles.name}>
          <span className={styles.first}>Umang</span>{" "}
          <span className={styles.last}>Sailor</span>
        </h1>
        <Image
          src="/portrait.webp"
          alt="Umang Sailor in glasses and a dark green shirt"
          width={625}
          height={1147}
          preload
          sizes="(min-width: 1024px) 40rem, 75vw"
          className={styles.portrait}
        />
      </div>
      <div className={styles.copy}>
        <p className="text-lead lg:max-w-[21rem]">
          Full-stack web developer in Surat, India. I build web apps with React
          and Next.js, on Node.js with MongoDB or PostgreSQL.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/project"
            className="btn btn-primary lg:!bg-white lg:!text-brand lg:hover:!bg-brand-soft"
          >
            See projects
          </Link>
          <Link
            href="/contact"
            className="btn btn-secondary lg:!border-white/60 lg:!text-white lg:hover:!border-white lg:hover:!bg-white/10"
          >
            Contact me
          </Link>
        </div>
      </div>
    </section>
  );
}
