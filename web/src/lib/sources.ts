/** The ingested source documents: the /sources endpoint. */

import { request } from "@/lib/practice";

export type Source = {
  id: string;
  title: string;
  publisher: string;
  tp_number: string | null;
  edition: string;
  published: string;
  retrieved_on: string;
  jurisdiction: "CA" | "non-CA";
  url: string;
};

export const NON_CA_NOTE =
  "Background only. Not a Canadian requirement; Transport Canada sources take precedence.";

export const listSources = () => request<Source[]>("/sources");
