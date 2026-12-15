// Official product marks and curated generic architecture role icons, server safe.
// Both are in colour at rest everywhere: diagrams, preview cards, lists and the sidebar (IC-1, IC-2; globals.css).
//
// Official product marks (unaltered; trademarks belong to their respective owners):
//   postgres   src/diagrams/architecture/logos/postgresql.svg (PostgreSQL Slonik elephant, PostgreSQL Licence / PCA trademark)
//   airflow    src/diagrams/architecture/logos/airflow.svg (Apache Airflow official 4-colour pinwheel, Apache 2.0 / ASF trademark)
//   delta      src/diagrams/architecture/logos/delta.svg (Delta Lake official mark on dark navy badge, Linux Foundation / Delta Lake trademark)
//   iceberg    marks/iceberg.png — https://iceberg.apache.org/assets/images/favicon.png (Apache Software Foundation trademark)
//   oracle     marks/oracle.svg — https://raw.githubusercontent.com/devicons/devicon/master/icons/oracle/oracle-original.svg (MIT; Oracle trademark), viewBox trimmed to wordmark
//   flink      marks/flink.png: https://flink.apache.org/img/logo/png/100/flink_squirrel_100_color.png (from https://flink.apache.org/material/; ASF trademark)
//   hudi       marks/hudi.png: the symbol of https://hudi.apache.org/assets/images/hudi.png without the wordmark, scaled
//              down, the same cut as the project's favicon (also listed at https://www.apache.org/logos/res/hudi/; ASF trademark)
//   python     src/diagrams/architecture/logos/python.svg (the mark the interactive diagram already uses for PyIceberg; PSF trademark)
//   snowflake  marks/snowflake.svg: the official white bug (snowflake-bug-reverse-rgb.svg, https://www.snowflake.com/brand-guidelines/ logo package)
//              on Mid Blue, a primary brand colour (hex in the file), because Snowflake Blue is only 2.37:1 on white (Snowflake trademark)
//   dynamodb, iot-core: marks/*.svg, AWS Architecture Icons package 07312026 (Arch_Amazon-DynamoDB_64, Arch_AWS-IoT-Core_64)
//   msk        marks/msk.svg: AWS Architecture Icons package 07312026, Arch_Amazon-Managed-Streaming-for-Apache-Kafka_64.svg
//   documentdb marks/documentdb.svg: AWS Architecture Icons package 07312026, Arch_Amazon-DocumentDB_64.svg
//   redis      marks/redis.svg — https://svgl.app/library/redis.svg (MIT; Redis Ltd. trademark)
//   ebs, kms, s3, glue, lake-formation, dms, athena, lambda — AWS Architecture Icons package 07312026, https://aws.amazon.com/architecture/icons/ (AWS trademark, permitted in architecture diagrams)
//   kafka, spark, trino — brand-paths.ts from react-icons/si (Simple Icons, CC0; trademarks of their owners) + brand-colours.json
//   dbt        brand-paths.ts from github.com/gilbarbara/logos logos/dbt-icon.svg (CC0; dbt Labs trademark) + brand-colours.json
//
// Curated generic role icons (Lucide, ISC licence; one icon and one colour token per role in styles/tokens.css, all >= 5:1 contrast):
//   api, web, database, cache, function, job, service, queue, store, alert, device, person, secret
import {
  AppWindow,
  Bell,
  Box,
  Cog,
  Database,
  HardDrive,
  Inbox,
  KeyRound,
  type LucideIcon,
  Radio,
  Server,
  SquareFunction,
  User,
  Webhook,
  Zap,
} from "lucide-react";
import type { CSSProperties } from "react";
import airflow from "@/diagrams/architecture/logos/airflow.svg";
import delta from "@/diagrams/architecture/logos/delta.svg";
import postgres from "@/diagrams/architecture/logos/postgresql.svg";
import python from "@/diagrams/architecture/logos/python.svg";
import colours from "./brand-colours.json";
import { brandPaths } from "./brand-paths";
import athena from "./marks/athena.svg";
import dms from "./marks/dms.svg";
import ebs from "./marks/ebs.svg";
import documentdb from "./marks/documentdb.svg";
import dynamodb from "./marks/dynamodb.svg";
import flink from "./marks/flink.png";
import glue from "./marks/glue.svg";
import hudi from "./marks/hudi.png";
import kms from "./marks/kms.svg";
import lakeFormation from "./marks/lake-formation.svg";
import iceberg from "./marks/iceberg.png";
import iotCore from "./marks/iot-core.svg";
import lambda from "./marks/lambda.svg";
import msk from "./marks/msk.svg";
import oracle from "./marks/oracle.svg";
import redis from "./marks/redis.svg";
import s3 from "./marks/s3.svg";
import snowflake from "./marks/snowflake.svg";

export type ProductIconName =
  | "postgres"
  | "kafka"
  | "iceberg"
  | "delta"
  | "spark"
  | "flink"
  | "trino"
  | "airflow"
  | "s3"
  | "glue"
  | "snowflake"
  | "dbt"
  | "dms"
  | "oracle"
  | "redis"
  | "athena"
  | "lambda"
  | "msk"
  | "kms"
  | "python"
  | "dynamodb"
  | "ebs"
  | "documentdb"
  | "iot-core"
  | "hudi"
  | "lake-formation";

export type RoleIconName =
  | "api"
  | "web"
  | "database"
  | "cache"
  | "function"
  | "job"
  | "service"
  | "queue"
  | "store"
  | "alert"
  | "device"
  | "person"
  | "secret";

/** Icons permitted on architecture diagrams, production boards and preview cards (never "generic"). */
export type ArchIconName = ProductIconName | RoleIconName;

export type BrandName = ArchIconName | "generic";

const files = { "iot-core": iotCore, "lake-formation": lakeFormation, airflow, athena, delta, dms, documentdb, dynamodb, ebs, flink, glue, hudi, iceberg,kms, lambda,msk, oracle, postgres, python, redis, s3, snowflake };

export const ROLE_ICONS: Record<RoleIconName, { icon: LucideIcon; token: string }> = {
  api: { icon: Webhook, token: "--role-api" },
  web: { icon: AppWindow, token: "--role-web" },
  database: { icon: Database, token: "--role-database" },
  cache: { icon: Zap, token: "--role-cache" },
  function: { icon: SquareFunction, token: "--role-function" },
  job: { icon: Cog, token: "--role-job" },
  service: { icon: Server, token: "--role-service" },
  queue: { icon: Inbox, token: "--role-queue" },
  store: { icon: HardDrive, token: "--role-store" },
  alert: { icon: Bell, token: "--role-alert" },
  device: { icon: Radio, token: "--role-device" },
  person: { icon: User, token: "--role-person" },
  secret: { icon: KeyRound, token: "--role-secret" },
};

/** The mark's own file, for a mark that is not a single-colour path or a role glyph. */
export function brandFile(name: BrandName): string | undefined {
  const file = (files as Partial<Record<BrandName, string | { src: string }>>)[name];
  return typeof file === "string" ? file : file?.src;
}

export function BrandIcon({ name, size = 16, title }: { name: BrandName; size?: number; title?: string }) {
  const a11y = title ? { role: "img", "aria-label": title } : { "aria-hidden": true };
  // Oracle's mark is a wide wordmark: a square box would draw it a few pixels tall.
  const shared = { ...a11y, "data-icon": name, width: name === "oracle" ? size * 2.5 : size, height: size };
  if (name in files) {
    const file = files[name as keyof typeof files] as string | { src: string };
    // The height is a style too: a stylesheet reset (img height: auto) beats the attribute.
    // eslint-disable-next-line @next/next/no-img-element -- a fixed local mark; next/image adds nothing
    return <img {...shared} alt={title ?? ""} src={typeof file === "string" ? file : file.src} style={{ height: size }} className="brand-icon shrink-0 object-contain" />;
  }
  if (name in ROLE_ICONS) {
    const { icon: Icon, token } = ROLE_ICONS[name as RoleIconName];
    return (
      <Icon
        {...shared}
        strokeWidth={1.75}
        className="brand-icon brand-icon-role shrink-0"
        style={{ "--brand": `var(${token})` } as CSSProperties}
      />
    );
  }
  if (name === "generic") return <Box {...shared} className="brand-icon brand-icon-glyph shrink-0" />;
  const [viewBox, d] = brandPaths[name as keyof typeof brandPaths];
  return (
    <svg {...shared} viewBox={viewBox} fill="currentColor" className="brand-icon shrink-0" style={{ "--brand": colours[name as keyof typeof colours] } as CSSProperties}>
      <path d={d} fillRule="evenodd" />
    </svg>
  );
}
