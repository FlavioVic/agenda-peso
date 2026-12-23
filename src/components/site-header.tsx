import Link from "next/link";
import { APP_NAME } from "@/config";
import { LogoMark } from "./logo";
import styles from "./site-header.module.css";
import { SiteNav } from "./site-nav";

export const SiteHeader = () => (
  <header className={styles.header}>
    <Link href="/" className={styles.brand}>
      <LogoMark />
      {APP_NAME}
    </Link>
    <SiteNav />
  </header>
);
