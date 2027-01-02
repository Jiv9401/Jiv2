"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import {
  Archive,
  Check,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Shirt,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import { SEED_COLLECTIONS } from "@/data/seed";
import type { Collection, Product, ProductVariant } from "@/types/database";
import { safeClientMediaSrc } from "@/lib/security/client-url";
import { notifyStorefrontUpdated } from "@/components/storefront/StorefrontConfigProvider";
import { formatINR } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export interface AdminCatalogTabProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

interface VariantDraft {
  id?: string;
  sku: string;
  color_name: string;
  color_hex: string;
  price_inr: number;
  cogs_inr: number;
  compare_at_price_inr: number | null;
  stock_qty: number;
  images: [string, string, string, string];
  preview_video_url: string;
  is_default: boolean;
}

interface ProductFormDraft {
  id?: string;
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  collection_id: string;
  fabric: string;
  weave_origin: string;
  zari_grade: string;
  length_meters: number;
  blouse_included: boolean;
  blouse_length_meters: number;
  care_instructions: string;
  hsn_code: string;
  gst_rate_percent: number;
  base_price_inr: number;
  compare_at_price_inr: number | null;
  is_featured: boolean;
  is_bridal_couture: boolean;
  is_active: boolean;
  variants: VariantDraft[];
}

const PAGE_SIZE = 25;
const MAX_BULK_CSV_BYTES = 5 * 1024 * 1024;
const MAX_BULK_CSV_ROWS = 500;

function parseCsvRecords(csvText: string): string[][] {
  const normalized = csvText
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch === '"') {
      if (inQuotes && normalized[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" && !inQuotes) {
      row.push(cell.trim());
      if (row.some((val) => val.length > 0)) {
        records.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((val) => val.length > 0)) {
    records.push(row);
  }
  return records;
}

function parseCsvTextToRows(csvText: string): Array<Record<string, string>> {
  const records = parseCsvRecords(csvText);
  if (records.length < 2) return [];
  const headers = records[0].map((h) => h.replace(/^\uFEFF/, "").trim());
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < records.length; i += 1) {
    const values = records[i];
    if (values.every((v) => v === "")) continue;
    const row: Record<string, string> = {};
    headers.forEach((header, idx) => {
      if (header) {
        row[header] = values[idx] ?? "";
      }
    });
    rows.push(row);
  }
  return rows;
}

function slugifyTitle(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function createEmptyVariant(index: number): VariantDraft {
  return {
    sku: `JIV-NEW-${String(index + 1).padStart(3, "0")}`,
    color_name: index === 0 ? "Heritage Wine" : `Shade ${index + 1}`,
    color_hex: index === 0 ? "#461D28" : "#874E2B",
    price_inr: 28500,
    cogs_inr: 14500,
    compare_at_price_inr: null,
    stock_qty: 5,
    images: ["", "", "", ""],
    preview_video_url: "",
    is_default: index === 0,
  };
}

function extractVariantFourImages(
  variant: ProductVariant
): [string, string, string, string] {
  const unique = Array.from(
    new Set(
      [
        variant.primary_image,
        variant.secondary_image,
        ...(variant.detail_images ?? []),
      ]
        .map((u) => (typeof u === "string" ? u.trim() : ""))
        .filter(Boolean)
    )
  ).slice(0, 4);
  return [
    unique[0] ?? "",
    unique[1] ?? "",
    unique[2] ?? "",
    unique[3] ?? "",
  ];
}

function productToDraft(
  product: Product | null,
  defaultCollectionId: string
): ProductFormDraft {
  if (!product) {
    return {
      title: "",
      slug: "",
      subtitle: "",
      description: "",
      collection_id: defaultCollectionId,
      fabric: "100% Pure Katan Mulberry Silk",
      weave_origin: "",
      zari_grade: "2G Pure Silver-Dipped Antique Zari",
      length_meters: 5.5,
      blouse_included: true,
      blouse_length_meters: 0.9,
      care_instructions:
        "Dry Clean Only. Air out in shade and wrap in unbleached cotton muslin.",
      hsn_code: "5007",
      gst_rate_percent: 5,
      base_price_inr: 28500,
      compare_at_price_inr: null,
      is_featured: false,
      is_bridal_couture: false,
      is_active: true,
      variants: [createEmptyVariant(0)],
    };
  }

  return {
    id: product.id,
    title: product.title,
    slug: product.slug,
    subtitle: product.subtitle,
    description: product.description,
    collection_id: product.collection_id,
    fabric: product.fabric,
    weave_origin: product.weave_origin,
    zari_grade: product.zari_grade,
    length_meters: product.length_meters,
    blouse_included: product.blouse_included,
    blouse_length_meters: product.blouse_length_meters,
    care_instructions: product.care_instructions,
    hsn_code: product.hsn_code,
    gst_rate_percent: product.gst_rate_percent,
    base_price_inr: product.base_price_inr,
    compare_at_price_inr: product.compare_at_price_inr,
    is_featured: product.is_featured,
    is_bridal_couture: product.is_bridal_couture,
    is_active: product.is_active,
    variants:
      product.variants.length > 0
        ? product.variants.map((v) => ({
            id: v.id,
            sku: v.sku,
            color_name: v.color_name,
            color_hex: v.color_hex,
            price_inr: v.price_inr,
            cogs_inr: v.cogs_inr ?? Math.round(v.price_inr * 0.52),
            compare_at_price_inr: v.compare_at_price_inr,
            stock_qty: v.stock_qty,
            images: extractVariantFourImages(v),
            preview_video_url: v.preview_video_url ?? "",
            is_default: v.is_default,
          }))
        : [createEmptyVariant(0)],
  };
}

export function AdminCatalogTab({ data, onRefresh }: AdminCatalogTabProps) {
  const [query, setQuery] = useState("");
  const [collectionFilter, setCollectionFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [page, setPage] = useState(1);

  // Inline quick edits keyed by `${productId}:${variantId}`
  const [quickEdits, setQuickEdits] = useState<
    Record<string, { price_inr: string; stock_qty: string }>
  >({});
  const [savingQuickKey, setSavingQuickKey] = useState<string | null>(null);
  const [seedingCatalog, setSeedingCatalog] = useState(false);
  const [showNewColForm, setShowNewColForm] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColSubtitle, setNewColSubtitle] = useState("");
  const [creatingCol, setCreatingCol] = useState(false);
  const [deletingColId, setDeletingColId] = useState<string | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [inlineColOpen, setInlineColOpen] = useState(false);
  const [inlineColName, setInlineColName] = useState("");
  const [creatingInlineCol, setCreatingInlineCol] = useState(false);
  const [catalogFeedback, setCatalogFeedback] = useState<string | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<ProductFormDraft | null>(null);
  const [savingModal, setSavingModal] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // Bulk Import Modal state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [parsedCsvRows, setParsedCsvRows] = useState<
    Array<Record<string, string>>
  >([]);
  const [zipFileName, setZipFileName] = useState<string | null>(null);
  const [imageMapText, setImageMapText] = useState("");
  const [importingBulk, setImportingBulk] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] = useState<{
    importedCount: number;
    errors: string[];
  } | null>(null);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.products.filter((product) => {
      if (
        collectionFilter !== "all" &&
        product.collection_id !== collectionFilter
      ) {
        return false;
      }
      if (statusFilter === "active" && !product.is_active) return false;
      if (statusFilter === "inactive" && product.is_active) return false;

      if (stockFilter === "low") {
        const hasLow = product.variants.some((v) => v.stock_qty <= 4);
        if (!hasLow) return false;
      } else if (stockFilter === "out") {
        const hasOut = product.variants.some((v) => v.stock_qty <= 0);
        if (!hasOut) return false;
      }

      if (!q) return true;
      return (
        product.title.toLowerCase().includes(q) ||
        product.slug.toLowerCase().includes(q) ||
        product.fabric.toLowerCase().includes(q) ||
        product.weave_origin.toLowerCase().includes(q) ||
        product.variants.some(
          (v) =>
            v.sku.toLowerCase().includes(q) ||
            v.color_name.toLowerCase().includes(q)
        )
      );
    });
  }, [data.products, query, collectionFilter, stockFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedProducts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, safePage]);

  const totalSkuCount = useMemo(
    () => data.products.reduce((sum, p) => sum + p.variants.length, 0),
    [data.products]
  );

  function getQuickState(product: Product, variant: ProductVariant) {
    const key = `${product.id}:${variant.id}`;
    return (
      quickEdits[key] ?? {
        price_inr: String(variant.price_inr),
        stock_qty: String(variant.stock_qty),
      }
    );
  }

  function setQuickField(
    productId: string,
    variant: ProductVariant,
    field: "price_inr" | "stock_qty",
    value: string
  ) {
    const key = `${productId}:${variant.id}`;
    setQuickEdits((prev) => ({
      ...prev,
      [key]: {
        price_inr: prev[key]?.price_inr ?? String(variant.price_inr),
        stock_qty: prev[key]?.stock_qty ?? String(variant.stock_qty),
        [field]: value,
      },
    }));
  }

  async function handleSaveQuickVariant(
    product: Product,
    variant: ProductVariant
  ) {
    const key = `${product.id}:${variant.id}`;
    const state = getQuickState(product, variant);
    const nextPrice = Number(state.price_inr);
    const nextStock = Number(state.stock_qty);

    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      setCatalogError("Price must be a valid positive number.");
      return;
    }
    if (!Number.isFinite(nextStock) || nextStock < 0) {
      setCatalogError("Stock quantity cannot be negative.");
      return;
    }

    setSavingQuickKey(key);
    setCatalogError(null);
    setCatalogFeedback(null);

    try {
      const res = await fetch(`/api/admin/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantId: variant.id,
          price_inr: Math.round(nextPrice),
          stock_qty: Math.floor(nextStock),
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Quick update failed");
      }

      setCatalogFeedback(
        `Updated ${variant.sku} (${variant.color_name}) — ${formatINR(nextPrice)}, ${Math.floor(nextStock)} in stock.`
      );
      notifyStorefrontUpdated("catalog");
      await onRefresh();
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : "Unable to update SKU"
      );
    } finally {
      setSavingQuickKey(null);
    }
  }

  const availableCollections = useMemo<Collection[]>(() => {
    return data.collections.length > 0
      ? [...data.collections]
      : [...SEED_COLLECTIONS];
  }, [data.collections]);

  function openNewModal() {
    const defaultCol = availableCollections[0]?.id ?? "";
    setDraft(productToDraft(null, defaultCol));
    setModalError(null);
    setModalOpen(true);
  }

  async function handleSeedCatalog() {
    setSeedingCatalog(true);
    setCatalogError(null);
    setCatalogFeedback(null);
    try {
      const res = await fetch("/api/admin/catalog/seed", { method: "POST" });
      const body = (await res.json().catch(() => null)) as {
        collectionsCount?: number;
        productsCount?: number;
        couponsCount?: number;
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Failed to import heritage catalog.");
      }
      setCatalogFeedback(
        `Imported ${body?.collectionsCount ?? 5} collections, ${body?.productsCount ?? 6} heritage sarees, and ${body?.couponsCount ?? 2} coupons into Supabase.`
      );
      notifyStorefrontUpdated("catalog");
      await onRefresh();
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : "Failed to import catalog."
      );
    } finally {
      setSeedingCatalog(false);
    }
  }

  async function handleCreateCollection(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!newColName.trim()) return;
    setCreatingCol(true);
    setCatalogError(null);
    setCatalogFeedback(null);
    try {
      const res = await fetch("/api/admin/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newColName.trim(),
          subtitle: newColSubtitle.trim(),
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Failed to create collection.");
      }
      setCatalogFeedback(`Collection "${newColName.trim()}" created.`);
      setNewColName("");
      setNewColSubtitle("");
      setShowNewColForm(false);
      notifyStorefrontUpdated("catalog");
      await onRefresh();
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : "Failed to create collection."
      );
    } finally {
      setCreatingCol(false);
    }
  }

  async function handleDeleteCollection(col: Collection) {
    const fallbackTarget = data.collections.find((c) => c.id !== col.id);
    const assignedCount = data.products.filter(
      (p) => p.collection_id === col.id
    ).length;
    if (
      assignedCount > 0 &&
      !window.confirm(
        `"${col.name}" currently has ${assignedCount} saree(s). ${
          fallbackTarget
            ? `Remove this category and move those sarees into "${fallbackTarget.name}"?`
            : "This category cannot be removed until you create another category to hold its sarees."
        }`
      )
    ) {
      return;
    }
    if (assignedCount > 0 && !fallbackTarget) {
      setCatalogError(
        `Create another category before removing "${col.name}" (${assignedCount} sarees assigned).`
      );
      return;
    }

    setDeletingColId(col.id);
    setCatalogError(null);
    setCatalogFeedback(null);
    try {
      const qs =
        assignedCount > 0 && fallbackTarget
          ? `?reassignTo=${encodeURIComponent(fallbackTarget.id)}`
          : "";
      const res = await fetch(`/api/admin/collections/${col.id}${qs}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Failed to remove collection.");
      }
      setCatalogFeedback(`Removed category "${col.name}".`);
      notifyStorefrontUpdated("catalog");
      await onRefresh();
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : "Failed to remove collection."
      );
    } finally {
      setDeletingColId(null);
    }
  }

  async function handleDeleteProduct(product: Product) {
    if (
      !window.confirm(
        `Remove "${product.title}" from the catalog? If it has existing customer orders, it will be safely archived.`
      )
    ) {
      return;
    }

    setDeletingProductId(product.id);
    setCatalogError(null);
    setCatalogFeedback(null);
    try {
      const res = await fetch(`/api/admin/products/${product.id}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => null)) as {
        archived?: boolean;
        deleted?: boolean;
        message?: string;
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Failed to delete saree.");
      }
      setCatalogFeedback(
        body?.message ??
          (body?.archived
            ? `Archived "${product.title}" because it appears in existing orders.`
            : `Deleted "${product.title}" from the catalog.`)
      );
      notifyStorefrontUpdated("catalog");
      await onRefresh();
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : "Failed to delete saree."
      );
    } finally {
      setDeletingProductId(null);
    }
  }

  async function handleCreateInlineCollection() {
    const name = inlineColName.trim();
    if (!name) return;
    setCreatingInlineCol(true);
    setModalError(null);
    try {
      const res = await fetch("/api/admin/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const body = (await res.json().catch(() => null)) as {
        collection?: Collection;
        error?: string;
      } | null;
      if (!res.ok || !body?.collection) {
        throw new Error(body?.error ?? "Failed to create category.");
      }
      const createdCol = body.collection;
      setDraft((prev) =>
        prev ? { ...prev, collection_id: createdCol.id } : prev
      );
      setInlineColName("");
      setInlineColOpen(false);
      notifyStorefrontUpdated("catalog");
      await onRefresh();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to create category."
      );
    } finally {
      setCreatingInlineCol(false);
    }
  }

  function openEditModal(product: Product) {
    const defaultCol = availableCollections[0]?.id ?? "";
    setDraft(productToDraft(product, defaultCol));
    setModalError(null);
    setModalOpen(true);
  }

  async function uploadMediaAsset(folder: string, file: File): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);

    const res = await fetch("/api/admin/media", {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      throw new Error(body?.error ?? "Upload failed");
    }
    const uploaded = (await res.json()) as { url: string };
    return uploaded.url;
  }

  async function handleUploadVariantImageSlot(
    variantIndex: number,
    slotIndex: number,
    file: File
  ) {
    const uploadKey = `${variantIndex}:img:${slotIndex}`;
    setUploadingField(uploadKey);
    setModalError(null);

    try {
      const url = await uploadMediaAsset(
        slotIndex === 0 ? "drapes" : "macros",
        file
      );
      setDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          variants: prev.variants.map((v, i) => {
            if (i !== variantIndex) return v;
            const nextImages: [string, string, string, string] = [...v.images];
            nextImages[slotIndex] = url;
            return { ...v, images: nextImages };
          }),
        };
      });
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Media upload failed"
      );
    } finally {
      setUploadingField(null);
    }
  }

  async function handleUploadMultipleVariantImages(
    variantIndex: number,
    files: FileList
  ) {
    const selected = Array.from(files).slice(0, 4);
    if (selected.length === 0) return;

    setUploadingField(`${variantIndex}:multi`);
    setModalError(null);

    try {
      const uploadedUrls: string[] = [];
      for (let i = 0; i < selected.length; i += 1) {
        const url = await uploadMediaAsset(i === 0 ? "drapes" : "macros", selected[i]);
        uploadedUrls.push(url);
      }

      setDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          variants: prev.variants.map((v, i) => {
            if (i !== variantIndex) return v;
            const nextImages: [string, string, string, string] = [...v.images];
            let cursor = 0;
            for (const url of uploadedUrls) {
              const emptyIdx = nextImages.findIndex((existing) => !existing.trim());
              const targetIdx = emptyIdx !== -1 ? emptyIdx : Math.min(3, cursor);
              nextImages[targetIdx] = url;
              cursor += 1;
            }
            return { ...v, images: nextImages };
          }),
        };
      });
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Batch photo upload failed"
      );
    } finally {
      setUploadingField(null);
    }
  }

  async function handleUploadVariantVideo(variantIndex: number, file: File) {
    const uploadKey = `${variantIndex}:preview_video_url`;
    setUploadingField(uploadKey);
    setModalError(null);

    try {
      const url = await uploadMediaAsset("videos", file);
      setDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          variants: prev.variants.map((v, i) =>
            i === variantIndex ? { ...v, preview_video_url: url } : v
          ),
        };
      });
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Video upload failed"
      );
    } finally {
      setUploadingField(null);
    }
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;

    setSavingModal(true);
    setModalError(null);

    try {
      if (!draft.title.trim()) throw new Error("Saree title is required.");
      if (draft.variants.length === 0) {
        throw new Error("At least one shade/SKU variant is required.");
      }

      const selectedCol = availableCollections.find(
        (c) => c.id === draft.collection_id
      );

      const payload = {
        ...draft,
        slug: draft.slug.trim() || slugifyTitle(draft.title),
        collection_slug: selectedCol?.slug,
        collection_name: selectedCol?.name,
        variants: draft.variants.map((v, idx) => {
          const { images: draftImages, ...restVariant } = v;
          const uniqueImages = Array.from(
            new Set(draftImages.map((u) => u.trim()).filter(Boolean))
          ).slice(0, 4);
          return {
            ...restVariant,
            is_default: idx === 0 ? true : v.is_default,
            primary_image: uniqueImages[0] ?? "",
            secondary_image: uniqueImages[1] ?? uniqueImages[0] ?? "",
            detail_images: uniqueImages.slice(2),
            preview_video_url: v.preview_video_url.trim() || null,
          };
        }),
      };

      const isEdit = Boolean(draft.id);
      const endpoint = isEdit
        ? `/api/admin/products/${draft.id}`
        : "/api/admin/products";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to save saree");
      }

      setModalOpen(false);
      setDraft(null);
      setCatalogFeedback(
        isEdit
          ? `Saved changes to "${payload.title}".`
          : `Added "${payload.title}" to the handloom catalog.`
      );
      notifyStorefrontUpdated("catalog");
      await onRefresh();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to save saree"
      );
    } finally {
      setSavingModal(false);
    }
  }

  async function handleCsvFileSelected(file: File) {
    setBulkError(null);
    setBulkResult(null);
    if (file.size > MAX_BULK_CSV_BYTES) {
      setBulkError("CSV file exceeds the 5 MB maximum upload limit.");
      setParsedCsvRows([]);
      setCsvFileName(null);
      return;
    }
    try {
      const text = await file.text();
      const rows = parseCsvTextToRows(text);
      if (rows.length === 0) {
        setBulkError(
          "No valid data rows found. Make sure your CSV includes the header row from the Excel/CSV template."
        );
        setParsedCsvRows([]);
        setCsvFileName(file.name);
        return;
      }
      if (rows.length > MAX_BULK_CSV_ROWS) {
        setBulkError(
          `CSV contains ${rows.length} rows, exceeding the maximum batch limit of ${MAX_BULK_CSV_ROWS} rows per upload.`
        );
        setParsedCsvRows([]);
        setCsvFileName(file.name);
        return;
      }
      setCsvFileName(file.name);
      setParsedCsvRows(rows);
    } catch {
      setBulkError("Unable to read CSV file.");
    }
  }

  async function handleBulkImportSubmit() {
    if (parsedCsvRows.length === 0) {
      setBulkError("Upload a valid CSV file exported from Excel first.");
      return;
    }

    setImportingBulk(true);
    setBulkError(null);
    setBulkResult(null);

    try {
      const imageZipUrls: Record<string, string> = {};
      for (const line of imageMapText.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          const val = trimmed.slice(eqIdx + 1).trim();
          if (key && val) imageZipUrls[key] = val;
        }
      }

      const res = await fetch("/api/admin/products/bulk-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: parsedCsvRows,
          imageZipUrls:
            Object.keys(imageZipUrls).length > 0 ? imageZipUrls : undefined,
        }),
      });

      const body = (await res.json().catch(() => null)) as {
        importedCount?: number;
        errors?: string[];
        error?: string;
      } | null;

      if (!res.ok) {
        throw new Error(body?.error ?? "Bulk import failed.");
      }

      const importedCount = body?.importedCount ?? 0;
      const errors = Array.isArray(body?.errors) ? body.errors : [];
      setBulkResult({ importedCount, errors });
      setCatalogFeedback(
        `Bulk import finished: ${importedCount} saree SKU row(s) imported into catalog.`
      );
      notifyStorefrontUpdated("catalog");
      await onRefresh();
    } catch (err) {
      setBulkError(
        err instanceof Error ? err.message : "Bulk import failed."
      );
    } finally {
      setImportingBulk(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
            Scalable Inventory &amp; Merchandising · 1,000+ SKU Plan Ready
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
            Saree Catalog ({data.products.length} Drapes · {totalSkuCount} SKUs)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/admin/products/bulk-import"
            download="jiv-fashion-saree-catalog-template.csv"
            className="inline-flex min-h-10 items-center justify-center gap-2 border border-[#E7DED2] bg-white px-4 py-2 text-xs font-semibold tracking-[0.1em] text-[#461D28] uppercase transition-colors hover:border-[#461D28] hover:bg-[#F3EADD]"
          >
            <Download className="h-3.5 w-3.5 text-[#874E2B]" aria-hidden="true" />
            <span>Download Excel/CSV Template</span>
          </a>

          <button
            type="button"
            onClick={() => {
              setBulkError(null);
              setBulkResult(null);
              setBulkOpen(true);
            }}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 border border-[#874E2B] bg-[#F3EADD] px-4 py-2 text-xs font-bold tracking-[0.1em] text-[#461D28] uppercase transition-colors hover:bg-[#E7DED2]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#874E2B]" aria-hidden="true" />
            <span>Bulk Import (CSV/Excel + Images ZIP)</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNewColForm((prev) => !prev)}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 border border-[#E7DED2] bg-white px-4 py-2 text-xs font-semibold tracking-[0.1em] text-[#461D28] uppercase transition-colors hover:border-[#461D28] hover:bg-[#F3EADD]"
          >
            <Plus className="h-3.5 w-3.5 text-[#874E2B]" aria-hidden="true" />
            <span>
              {showNewColForm
                ? "Close Categories"
                : `Manage Categories (${data.collections.length})`}
            </span>
          </button>

          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 border border-[#31121B] bg-[#461D28] px-5 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Saree</span>
          </button>
        </div>
      </div>

      {(data.collections.length === 0 || data.products.length === 0) ? (
        <Card className="border-[#874E2B]/40 bg-[#F3EADD] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[10px] font-bold tracking-[0.18em] text-[#874E2B] uppercase">
                Live Database Initialization
              </p>
              <p className="mt-1 text-sm font-semibold text-[#31121B]">
                Your live Supabase catalog currently has {data.collections.length} collection(s) and {data.products.length} saree(s).
              </p>
              <p className="mt-0.5 text-xs text-[#695B53]">
                Populate the starter JIV FASHION collections, sarees, and coupons into Supabase with one click, or create your own collection first.
              </p>
            </div>
            <button
              type="button"
              disabled={seedingCatalog}
              onClick={() => void handleSeedCatalog()}
              className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.12em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
            >
              {seedingCatalog
                ? "Importing Catalog..."
                : "Import Heritage Catalog (5 Collections · 6 Sarees)"}
            </button>
          </div>
        </Card>
      ) : null}

      {showNewColForm ? (
        <Card className="space-y-4 border-[#E7DED2] bg-white p-4 sm:p-5">
          <form
            onSubmit={handleCreateCollection}
            className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
          >
            <div className="sm:col-span-5">
              <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Add New Category / Collection Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Paithani Heritage"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Subtitle
              </label>
              <input
                type="text"
                maxLength={160}
                value={newColSubtitle}
                onChange={(e) => setNewColSubtitle(e.target.value)}
                placeholder="Handwoven Yeola Mulberry Silk"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={creatingCol}
                className="min-h-10 w-full cursor-pointer bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.12em] text-[#F8EDDA] uppercase hover:bg-[#31121B] disabled:opacity-50"
              >
                {creatingCol ? "Saving..." : "Add Category"}
              </button>
            </div>
          </form>

          {data.collections.length > 0 ? (
            <div className="border-t border-[#E7DED2] pt-3">
              <p className="mb-2 text-[10px] font-bold tracking-[0.16em] text-[#695B53] uppercase">
                Existing Store Categories ({data.collections.length})
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {data.collections.map((col) => {
                  const count = data.products.filter(
                    (p) => p.collection_id === col.id
                  ).length;
                  return (
                    <div
                      key={col.id}
                      className="flex items-center justify-between gap-2 border border-[#E7DED2] bg-[#FCF9F3] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#461D28]">
                          {col.name}
                        </p>
                        <p className="truncate font-mono text-[10px] text-[#695B53]">
                          /collections/{col.slug} · {count} saree
                          {count === 1 ? "" : "s"}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={deletingColId === col.id}
                        onClick={() => void handleDeleteCollection(col)}
                        aria-label={`Remove category ${col.name}`}
                        className="inline-flex min-h-8 min-w-8 shrink-0 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#8C4A30] hover:border-[#8C4A30] disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </Card>
      ) : null}

      {/* Filters Bar */}
      <Card className="border-[#E7DED2] bg-white p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-5">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#695B53]"
              aria-hidden="true"
            />
            <input
              type="search"
              maxLength={120}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, SKU, fabric, weave, or shade..."
              aria-label="Search saree catalog"
              className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] pr-3 pl-9 text-sm text-[#2D2020] placeholder:text-[#695B53] focus:border-[#461D28] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={collectionFilter}
              onChange={(e) => {
                setCollectionFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by collection"
              className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-medium text-[#2D2020] focus:border-[#461D28] focus:outline-none"
            >
              <option value="all">All Collections</option>
              {data.collections.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={stockFilter}
              onChange={(e) => {
                setStockFilter(e.target.value as "all" | "low" | "out");
                setPage(1);
              }}
              aria-label="Filter by stock level"
              className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-medium text-[#2D2020] focus:border-[#461D28] focus:outline-none"
            >
              <option value="all">All Stock</option>
              <option value="low">Low Stock (≤ 4)</option>
              <option value="out">Out of Stock (0)</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(
                  e.target.value as "all" | "active" | "inactive"
                );
                setPage(1);
              }}
              aria-label="Filter by active status"
              className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-medium text-[#2D2020] focus:border-[#461D28] focus:outline-none"
            >
              <option value="all">All Status</option>
              <option value="active">Active Only</option>
              <option value="inactive">Archived / Hidden</option>
            </select>
          </div>
        </div>
      </Card>

      {catalogFeedback ? (
        <div className="border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
          {catalogFeedback}
        </div>
      ) : null}
      {catalogError ? (
        <div className="border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
          {catalogError}
        </div>
      ) : null}

      {/* Scalable SKU Table */}
      <Card className="border-[#E7DED2] bg-white p-4 sm:p-6">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
                <th className="py-3 pr-4">Saree &amp; Collection</th>
                <th className="py-3 pr-4">Weave &amp; GST</th>
                <th className="py-3 pr-4">Variants / Quick Price &amp; Stock</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DED2]">
              {pagedProducts.map((product) => (
                <tr key={product.id} className="align-top hover:bg-[#FCF9F3]">
                  <td className="py-4 pr-4">
                    <div className="flex items-start gap-3">
                      {safeClientMediaSrc(
                        product.variants[0]?.primary_image,
                        ""
                      ) ? (
                        <Image
                          src={safeClientMediaSrc(
                            product.variants[0]?.primary_image,
                            ""
                          )}
                          alt={product.title}
                          width={44}
                          height={56}
                          unoptimized
                          className="h-14 w-11 shrink-0 border border-[#E7DED2] object-cover"
                        />
                      ) : (
                        <span className="inline-flex h-14 w-11 shrink-0 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#874E2B]">
                          <Shirt className="h-4 w-4" aria-hidden="true" />
                        </span>
                      )}
                      <div>
                        <p className="font-serif text-base font-semibold text-[#2D2020]">
                          {product.title}
                        </p>
                        <p className="text-xs text-[#695B53]">
                          {product.collection_name ?? "Collection"} ·{" "}
                          <span className="font-mono">{product.slug}</span>
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                              product.is_active
                                ? "bg-[#461D28] text-[#F8EDDA]"
                                : "border border-[#E7DED2] bg-[#FCF9F3] text-[#695B53]"
                            }`}
                          >
                            {product.is_active ? "Live" : "Hidden"}
                          </span>
                          {product.is_bridal_couture ? (
                            <span className="border border-[#874E2B]/40 bg-[#F3EADD] px-2 py-0.5 text-[10px] font-bold text-[#874E2B] uppercase">
                              Bridal Couture
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-4 pr-4 text-xs text-[#695B53]">
                    <p className="font-medium text-[#2D2020]">
                      {product.fabric}
                    </p>
                    {product.weave_origin?.trim() ? (
                      <p>{product.weave_origin}</p>
                    ) : null}
                    <p className="mt-1 font-mono text-[11px] text-[#874E2B]">
                      HSN {product.hsn_code} · GST {product.gst_rate_percent}%
                    </p>
                  </td>

                  <td className="py-4 pr-4">
                    <div className="space-y-2">
                      {product.variants.map((variant) => {
                        const key = `${product.id}:${variant.id}`;
                        const quick = getQuickState(product, variant);
                        const isSaving = savingQuickKey === key;

                        return (
                          <div
                            key={variant.id}
                            className="flex flex-wrap items-center gap-2 border border-[#E7DED2] bg-[#FCF9F3] px-2.5 py-2"
                          >
                            <span
                              className="h-4 w-4 shrink-0 border border-[#2D2020]/25"
                              style={{ backgroundColor: variant.color_hex }}
                              title={variant.color_name}
                            />
                            <div className="min-w-[130px] flex-1">
                              <p className="font-mono text-[11px] font-bold text-[#461D28]">
                                {variant.sku}
                              </p>
                              <p className="text-[11px] text-[#695B53]">
                                {variant.color_name}
                              </p>
                            </div>

                            <label className="flex items-center gap-1 text-[11px] text-[#695B53]">
                              <span>₹</span>
                              <input
                                type="number"
                                min={1}
                                value={quick.price_inr}
                                onChange={(e) =>
                                  setQuickField(
                                    product.id,
                                    variant,
                                    "price_inr",
                                    e.target.value
                                  )
                                }
                                aria-label={`Price for ${variant.sku}`}
                                className="min-h-10 w-24 border border-[#E7DED2] bg-white px-2 text-xs font-semibold text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                              />
                            </label>

                            <label className="flex items-center gap-1 text-[11px] text-[#695B53]">
                              <span>Qty</span>
                              <input
                                type="number"
                                min={0}
                                value={quick.stock_qty}
                                onChange={(e) =>
                                  setQuickField(
                                    product.id,
                                    variant,
                                    "stock_qty",
                                    e.target.value
                                  )
                                }
                                aria-label={`Stock quantity for ${variant.sku}`}
                                className="min-h-10 w-16 border border-[#E7DED2] bg-white px-2 text-xs font-semibold text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                              />
                            </label>

                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => {
                                void handleSaveQuickVariant(product, variant);
                              }}
                              className="inline-flex min-h-10 items-center gap-1 border border-[#461D28] bg-[#461D28] px-3 text-[10px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase hover:bg-[#682D3D] disabled:opacity-50"
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>{isSaving ? "..." : "Save"}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </td>

                  <td className="py-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-2 text-xs font-semibold tracking-[0.12em] text-[#461D28] uppercase hover:border-[#461D28] hover:bg-[#F3EADD]"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit Saree</span>
                      </button>

                      <button
                        type="button"
                        disabled={deletingProductId === product.id}
                        onClick={() => void handleDeleteProduct(product)}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold tracking-[0.1em] text-red-700 uppercase hover:bg-red-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {deletingProductId === product.id
                            ? "Deleting..."
                            : "Delete"}
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {pagedProducts.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-8 text-center text-sm text-[#695B53]"
                  >
                    No sarees match the current filters.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E7DED2] pt-4 text-xs text-[#695B53]">
          <p className="tabular-nums">
            Showing{" "}
            {filteredProducts.length === 0
              ? 0
              : (safePage - 1) * PAGE_SIZE + 1}
            –{Math.min(safePage * PAGE_SIZE, filteredProducts.length)} of{" "}
            {filteredProducts.length} sarees
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-10 border border-[#E7DED2] bg-white px-4 font-semibold text-[#461D28] uppercase hover:border-[#461D28] disabled:opacity-40"
            >
              Prev
            </button>
            <span className="px-2 font-semibold text-[#2D2020] tabular-nums">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-10 border border-[#E7DED2] bg-white px-4 font-semibold text-[#461D28] uppercase hover:border-[#461D28] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </Card>

      {/* New / Edit Saree Modal */}
      {modalOpen && draft ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={draft.id ? "Edit Saree" : "New Saree"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#31121B]/70 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto border border-[#E7DED2] bg-[#FCF9F3] p-5 shadow-2xl sm:p-7">
            <div className="flex items-center justify-between border-b border-[#E7DED2] pb-4">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
                  Handloom Catalog Studio
                </p>
                <h3 className="font-serif text-2xl font-medium text-[#2D2020]">
                  {draft.id ? `Edit Saree — ${draft.title}` : "Add New Saree"}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close saree editor"
                onClick={() => {
                  setModalOpen(false);
                  setDraft(null);
                }}
                className="inline-flex min-h-10 min-w-10 items-center justify-center border border-[#E7DED2] bg-white text-[#461D28] hover:border-[#461D28]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {modalError ? (
              <div className="mt-4 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
                {modalError}
              </div>
            ) : null}

            <form onSubmit={handleSaveModal} className="mt-5 space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Saree Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={draft.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              title: val,
                              slug: prev.id ? prev.slug : slugifyTitle(val),
                            }
                          : prev
                      );
                    }}
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    URL Slug
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={draft.slug}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, slug: e.target.value } : prev
                      )
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 font-mono text-sm focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Subtitle
                  </label>
                  <input
                    type="text"
                    maxLength={260}
                    value={draft.subtitle}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, subtitle: e.target.value } : prev
                      )
                    }
                    placeholder="Pure Mulberry Silk • Kadhua Zari"
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                      Category / Collection
                    </label>
                    <button
                      type="button"
                      onClick={() => setInlineColOpen((prev) => !prev)}
                      className="text-[10px] font-bold tracking-[0.12em] text-[#874E2B] uppercase hover:text-[#461D28] cursor-pointer"
                    >
                      {inlineColOpen ? "Cancel" : "+ Quick Add Category"}
                    </button>
                  </div>
                  <select
                    value={draft.collection_id}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, collection_id: e.target.value } : prev
                      )
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                  >
                    {availableCollections.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.name}
                      </option>
                    ))}
                  </select>
                  {inlineColOpen ? (
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        maxLength={80}
                        value={inlineColName}
                        onChange={(e) => setInlineColName(e.target.value)}
                        placeholder="New category name (e.g. Patola Silk)"
                        className="min-h-9 flex-1 border border-[#E7DED2] bg-white px-2.5 text-xs focus:border-[#461D28] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={creatingInlineCol || !inlineColName.trim()}
                        onClick={() => void handleCreateInlineCollection()}
                        className="min-h-9 cursor-pointer bg-[#461D28] px-3 text-[10px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase hover:bg-[#31121B] disabled:opacity-50"
                      >
                        {creatingInlineCol ? "..." : "Create & Select"}
                      </button>
                    </div>
                  ) : null}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Fabric Composition
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={draft.fabric}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, fabric: e.target.value } : prev
                      )
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Zari Grade
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={draft.zari_grade}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, zari_grade: e.target.value } : prev
                      )
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold tracking-[0.12em] text-[#695B53] uppercase">
                      Base ₹
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={draft.base_price_inr}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev
                            ? { ...prev, base_price_inr: Number(e.target.value) }
                            : prev
                        )
                      }
                      className="min-h-10 w-full border border-[#E7DED2] bg-white px-2.5 text-sm focus:border-[#461D28] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold tracking-[0.12em] text-[#695B53] uppercase">
                      HSN
                    </label>
                    <input
                      type="text"
                      maxLength={16}
                      value={draft.hsn_code}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev ? { ...prev, hsn_code: e.target.value } : prev
                        )
                      }
                      className="min-h-10 w-full border border-[#E7DED2] bg-white px-2.5 text-sm focus:border-[#461D28] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold tracking-[0.12em] text-[#695B53] uppercase">
                      GST %
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={draft.gst_rate_percent}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                gst_rate_percent: Number(e.target.value),
                              }
                            : prev
                        )
                      }
                      className="min-h-10 w-full border border-[#E7DED2] bg-white px-2.5 text-sm focus:border-[#461D28] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Editorial Description
                  </label>
                  <textarea
                    rows={3}
                    maxLength={4000}
                    value={draft.description}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, description: e.target.value } : prev
                      )
                    }
                    className="w-full border border-[#E7DED2] bg-white px-3 py-2 text-sm focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-5 sm:col-span-2">
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-[#2D2020]">
                    <input
                      type="checkbox"
                      checked={draft.is_active}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev ? { ...prev, is_active: e.target.checked } : prev
                        )
                      }
                      className="h-4 w-4 accent-[#461D28]"
                    />
                    <span>Active on Storefront</span>
                  </label>
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-[#2D2020]">
                    <input
                      type="checkbox"
                      checked={draft.is_featured}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev
                            ? { ...prev, is_featured: e.target.checked }
                            : prev
                        )
                      }
                      className="h-4 w-4 accent-[#461D28]"
                    />
                    <span>Featured Showcase</span>
                  </label>
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-[#2D2020]">
                    <input
                      type="checkbox"
                      checked={draft.is_bridal_couture}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev
                            ? { ...prev, is_bridal_couture: e.target.checked }
                            : prev
                        )
                      }
                      className="h-4 w-4 accent-[#461D28]"
                    />
                    <span>Bridal Couture</span>
                  </label>
                </div>
              </div>

              {/* Variant Swatches & Media Uploader */}
              <div className="space-y-4 border-t border-[#E7DED2] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold tracking-[0.18em] text-[#461D28] uppercase">
                      Shade Variants, COGS &amp; Media ({draft.variants.length})
                    </h4>
                    <p className="text-xs text-[#695B53]">
                      Upload drape photos, macro zari textures, or showcase
                      videos directly via Atelier Media Storage.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              variants: [
                                ...prev.variants,
                                createEmptyVariant(prev.variants.length),
                              ],
                            }
                          : prev
                      )
                    }
                    className="inline-flex min-h-10 items-center gap-1.5 border border-[#461D28] bg-white px-3.5 text-xs font-bold tracking-[0.12em] text-[#461D28] uppercase hover:bg-[#F3EADD]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Shade Variant</span>
                  </button>
                </div>

                {draft.variants.map((variant, idx) => (
                  <div
                    key={`variant-draft-${idx}`}
                    className="space-y-4 border border-[#E7DED2] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7DED2] pb-3">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-5 w-5 border border-[#2D2020]/30"
                          style={{ backgroundColor: variant.color_hex }}
                        />
                        <span className="text-xs font-bold tracking-[0.14em] text-[#461D28] uppercase">
                          Variant {idx + 1} · {variant.sku || "NEW SKU"}
                        </span>
                      </div>
                      {draft.variants.length > 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    variants: prev.variants.filter(
                                      (_, i) => i !== idx
                                    ),
                                  }
                                : prev
                            )
                          }
                          className="inline-flex min-h-10 items-center gap-1 border border-[#E7DED2] px-3 text-xs font-semibold text-[#8C4A30] hover:border-[#8C4A30]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                          SKU
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={variant.sku}
                          onChange={(e) =>
                            setDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    variants: prev.variants.map((v, i) =>
                                      i === idx
                                        ? {
                                            ...v,
                                            sku: e.target.value.toUpperCase(),
                                          }
                                        : v
                                    ),
                                  }
                                : prev
                            )
                          }
                          className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 font-mono text-xs uppercase focus:border-[#461D28] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                          Color Name
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={variant.color_name}
                          onChange={(e) =>
                            setDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    variants: prev.variants.map((v, i) =>
                                      i === idx
                                        ? { ...v, color_name: e.target.value }
                                        : v
                                    ),
                                  }
                                : prev
                            )
                          }
                          className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs focus:border-[#461D28] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                          Swatch Hex
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={variant.color_hex}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      variants: prev.variants.map((v, i) =>
                                        i === idx
                                          ? { ...v, color_hex: e.target.value }
                                          : v
                                      ),
                                    }
                                  : prev
                              )
                            }
                            className="h-10 w-12 cursor-pointer border border-[#E7DED2] bg-white p-1"
                          />
                          <input
                            type="text"
                            maxLength={9}
                            value={variant.color_hex}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      variants: prev.variants.map((v, i) =>
                                        i === idx
                                          ? { ...v, color_hex: e.target.value }
                                          : v
                                      ),
                                    }
                                  : prev
                              )
                            }
                            className="min-h-10 flex-1 border border-[#E7DED2] bg-[#FCF9F3] px-2.5 font-mono text-xs focus:border-[#461D28] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                          Retail Price (INR)
                        </label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={variant.price_inr}
                          onChange={(e) =>
                            setDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    variants: prev.variants.map((v, i) =>
                                      i === idx
                                        ? {
                                            ...v,
                                            price_inr: Number(e.target.value),
                                          }
                                        : v
                                    ),
                                  }
                                : prev
                            )
                          }
                          className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs focus:border-[#461D28] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                          Weaver COGS (INR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={variant.cogs_inr}
                          onChange={(e) =>
                            setDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    variants: prev.variants.map((v, i) =>
                                      i === idx
                                        ? {
                                            ...v,
                                            cogs_inr: Number(e.target.value),
                                          }
                                        : v
                                    ),
                                  }
                                : prev
                            )
                          }
                          className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs focus:border-[#461D28] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                          Stock Qty
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={variant.stock_qty}
                          onChange={(e) =>
                            setDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    variants: prev.variants.map((v, i) =>
                                      i === idx
                                        ? {
                                            ...v,
                                            stock_qty: Number(e.target.value),
                                          }
                                        : v
                                    ),
                                  }
                                : prev
                            )
                          }
                          className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs focus:border-[#461D28] focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* 4 Photos per Saree Colour + Optional Video */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[10px] font-bold tracking-[0.14em] text-[#461D28] uppercase">
                          Colour Photos (Upload up to 4 images for{" "}
                          {variant.color_name || `Shade ${idx + 1}`})
                        </p>
                        <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-[#461D28] bg-[#461D28] px-3 text-[10px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase hover:bg-[#31121B]">
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {uploadingField === `${idx}:multi`
                              ? "Uploading Photos..."
                              : "Upload Up To 4 Photos"}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="sr-only"
                            onChange={(e) => {
                              if (e.target.files && e.target.files.length > 0) {
                                void handleUploadMultipleVariantImages(
                                  idx,
                                  e.target.files
                                );
                                e.target.value = "";
                              }
                            }}
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {(
                          [
                            "Photo 1 · Front Drape",
                            "Photo 2 · Pallu & Pleats",
                            "Photo 3 · Border / Zari",
                            "Photo 4 · Full / Detail",
                          ] as const
                        ).map((slotLabel, slotIdx) => {
                          const uploadKey = `${idx}:img:${slotIdx}`;
                          const isUploading = uploadingField === uploadKey;
                          const currentUrl = variant.images[slotIdx] ?? "";
                          const safePreview = safeClientMediaSrc(currentUrl, "");

                          return (
                            <div
                              key={slotLabel}
                              className="space-y-2 border border-[#E7DED2] bg-[#FCF9F3] p-2.5"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <label className="block text-[10px] font-semibold tracking-[0.12em] text-[#695B53] uppercase">
                                  {slotLabel}
                                </label>
                                {currentUrl ? (
                                  <button
                                    type="button"
                                    aria-label={`Clear ${slotLabel}`}
                                    onClick={() =>
                                      setDraft((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              variants: prev.variants.map(
                                                (v, i) => {
                                                  if (i !== idx) return v;
                                                  const nextImages: [
                                                    string,
                                                    string,
                                                    string,
                                                    string,
                                                  ] = [...v.images];
                                                  nextImages[slotIdx] = "";
                                                  return {
                                                    ...v,
                                                    images: nextImages,
                                                  };
                                                }
                                              ),
                                            }
                                          : prev
                                      )
                                    }
                                    className="inline-flex h-6 w-6 cursor-pointer items-center justify-center text-[#8C4A30] hover:bg-[#F3EADD]"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                ) : null}
                              </div>

                              <input
                                type="text"
                                maxLength={2048}
                                value={currentUrl}
                                onChange={(e) =>
                                  setDraft((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          variants: prev.variants.map((v, i) => {
                                            if (i !== idx) return v;
                                            const nextImages: [
                                              string,
                                              string,
                                              string,
                                              string,
                                            ] = [...v.images];
                                            nextImages[slotIdx] = e.target.value;
                                            return { ...v, images: nextImages };
                                          }),
                                        }
                                      : prev
                                  )
                                }
                                placeholder="https://... or upload"
                                className="min-h-9 w-full border border-[#E7DED2] bg-white px-2 text-xs focus:border-[#461D28] focus:outline-none"
                              />

                              <div className="flex items-center justify-between gap-2">
                                <label className="inline-flex min-h-9 cursor-pointer items-center gap-1 border border-[#874E2B] bg-[#F3EADD] px-2.5 text-[10px] font-bold tracking-[0.1em] text-[#461D28] uppercase hover:bg-[#E7DED2]">
                                  <Upload
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {isUploading ? "Uploading..." : "Upload"}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        void handleUploadVariantImageSlot(
                                          idx,
                                          slotIdx,
                                          file
                                        );
                                        e.target.value = "";
                                      }
                                    }}
                                  />
                                </label>
                                {safePreview ? (
                                  <Image
                                    src={safePreview}
                                    alt={`${variant.color_name} ${slotLabel}`}
                                    width={40}
                                    height={48}
                                    unoptimized
                                    className="h-12 w-10 border border-[#E7DED2] object-cover object-top"
                                  />
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="space-y-2 border border-[#E7DED2] bg-[#FCF9F3] p-2.5">
                        <label className="block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                          Drape Video (Optional)
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            maxLength={2048}
                            value={variant.preview_video_url}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      variants: prev.variants.map((v, i) =>
                                        i === idx
                                          ? {
                                              ...v,
                                              preview_video_url: e.target.value,
                                            }
                                          : v
                                      ),
                                    }
                                  : prev
                              )
                            }
                            placeholder="https://... or upload MP4/WebM drape video"
                            className="min-h-9 min-w-[200px] flex-1 border border-[#E7DED2] bg-white px-2.5 text-xs focus:border-[#461D28] focus:outline-none"
                          />
                          <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-[#874E2B] bg-[#F3EADD] px-3 text-[10px] font-bold tracking-[0.12em] text-[#461D28] uppercase hover:bg-[#E7DED2]">
                            <Upload
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>
                              {uploadingField === `${idx}:preview_video_url`
                                ? "Uploading..."
                                : "Upload Video"}
                            </span>
                            <input
                              type="file"
                              accept="video/*"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  void handleUploadVariantVideo(idx, file);
                                  e.target.value = "";
                                }
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap justify-end gap-3 border-t border-[#E7DED2] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setDraft(null);
                  }}
                  className="min-h-10 border border-[#E7DED2] bg-white px-5 py-2 text-xs font-semibold tracking-[0.14em] text-[#695B53] uppercase hover:border-[#461D28]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingModal}
                  className="min-h-10 border border-[#31121B] bg-[#461D28] px-6 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase hover:bg-[#682D3D] disabled:opacity-50"
                >
                  {savingModal
                    ? "Saving Saree..."
                    : draft.id
                      ? "Save Changes"
                      : "Publish New Saree"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Bulk Import (CSV/Excel + Images ZIP) Modal */}
      {bulkOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bulk Import Saree Catalog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#31121B]/70 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto border border-[#E7DED2] bg-[#FCF9F3] p-5 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-3 border-b border-[#E7DED2] pb-4">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
                  Plan SKU Capacity · {totalSkuCount} Active SKUs (1,000+ SKU
                  Ready)
                </p>
                <h3 className="mt-1 font-serif text-2xl font-medium text-[#2D2020]">
                  Bulk Import (CSV/Excel + Images ZIP)
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close bulk import modal"
                onClick={() => setBulkOpen(false)}
                className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#461D28] hover:border-[#461D28]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {bulkError ? (
              <div
                role="alert"
                className="mt-4 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]"
              >
                {bulkError}
              </div>
            ) : null}

            {bulkResult ? (
              <div className="mt-4 space-y-2 border border-[#461D28]/35 bg-[#F3EADD] px-4 py-3 text-xs text-[#2D2020]">
                <p className="font-semibold text-[#461D28]">
                  Imported {bulkResult.importedCount} product/variant row(s).
                </p>
                {bulkResult.errors.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-4 text-[#8C4A30]">
                    {bulkResult.errors.slice(0, 8).map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            <div className="mt-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border border-[#E7DED2] bg-white p-4">
                <div>
                  <p className="text-xs font-semibold text-[#2D2020]">
                    Step 1 — Download Official Excel / CSV Template
                  </p>
                  <p className="text-[11px] text-[#695B53]">
                    Includes HSN 5007, GST %, SKU, Color Hex, Price, COGS, and
                    Image columns.
                  </p>
                </div>
                <a
                  href="/api/admin/products/bulk-import"
                  download="jiv-fashion-saree-catalog-template.csv"
                  className="inline-flex min-h-10 items-center gap-1.5 border border-[#461D28] bg-[#FCF9F3] px-3.5 py-2 text-xs font-semibold text-[#461D28] uppercase hover:bg-[#461D28] hover:text-[#F8EDDA]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download Template CSV</span>
                </a>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="border border-[#E7DED2] bg-white p-4">
                  <p className="text-xs font-semibold text-[#2D2020]">
                    Step 2 — Upload CSV / Excel Export (.csv)
                  </p>
                  <p className="mt-1 text-[11px] text-[#695B53]">
                    Parsed client-side before upload. Supports up to 500 SKU rows (max 5 MB).
                  </p>
                  <label className="mt-3 inline-flex min-h-10 cursor-pointer items-center gap-2 border border-[#874E2B] bg-[#F3EADD] px-3.5 text-xs font-semibold text-[#461D28] uppercase hover:bg-[#E7DED2]">
                    <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                    <span>{csvFileName ? "Replace CSV" : "Choose CSV File"}</span>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleCsvFileSelected(file);
                      }}
                    />
                  </label>
                  {csvFileName ? (
                    <p className="mt-2 font-mono text-[11px] text-[#461D28]">
                      {csvFileName} · {parsedCsvRows.length} row(s) ready
                    </p>
                  ) : null}
                </div>

                <div className="border border-[#E7DED2] bg-white p-4">
                  <p className="text-xs font-semibold text-[#2D2020]">
                    Step 3 — Optional Images ZIP Archive (.zip)
                  </p>
                  <p className="mt-1 text-[11px] text-[#695B53]">
                    Attach your SKU image bundle (.zip) and optional filename-to-URL
                    mapping below.
                  </p>
                  <label className="mt-3 inline-flex min-h-10 cursor-pointer items-center gap-2 border border-[#E7DED2] bg-[#FCF9F3] px-3.5 text-xs font-semibold text-[#2D2020] uppercase hover:border-[#461D28]">
                    <Archive className="h-4 w-4 text-[#874E2B]" aria-hidden="true" />
                    <span>{zipFileName ? "Replace ZIP" : "Attach Images .zip"}</span>
                    <input
                      type="file"
                      accept=".zip,application/zip"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setZipFileName(file.name);
                      }}
                    />
                  </label>
                  {zipFileName ? (
                    <p className="mt-2 font-mono text-[11px] text-[#874E2B]">
                      Attached: {zipFileName}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="border border-[#E7DED2] bg-white p-4">
                <label
                  htmlFor="bulk-img-map"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Optional Image Filename → CDN URL Map (one per line:
                  filename.jpg=https://...)
                </label>
                <textarea
                  id="bulk-img-map"
                  rows={3}
                  maxLength={50000}
                  value={imageMapText}
                  onChange={(e) => setImageMapText(e.target.value)}
                  placeholder="JIV-BAN-001.jpg=https://images.unsplash.com/..."
                  className="w-full border border-[#E7DED2] bg-[#FCF9F3] p-2.5 font-mono text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              {parsedCsvRows.length > 0 ? (
                <div className="border border-[#E7DED2] bg-white p-4">
                  <p className="mb-2 text-[11px] font-semibold tracking-[0.14em] text-[#461D28] uppercase">
                    Preview ({Math.min(5, parsedCsvRows.length)} of{" "}
                    {parsedCsvRows.length} rows)
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E7DED2] text-[10px] font-semibold text-[#695B53] uppercase">
                          <th className="py-2 pr-3">Title</th>
                          <th className="py-2 pr-3">SKU</th>
                          <th className="py-2 pr-3">Color</th>
                          <th className="py-2 pr-3">Price (₹)</th>
                          <th className="py-2">Stock</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7DED2]">
                        {parsedCsvRows.slice(0, 5).map((r, i) => (
                          <tr key={i}>
                            <td className="py-2 pr-3 font-medium text-[#2D2020]">
                              {r.Title || r.title || "—"}
                            </td>
                            <td className="py-2 pr-3 font-mono text-[#461D28]">
                              {r.SKU || r.sku || "—"}
                            </td>
                            <td className="py-2 pr-3 text-[#695B53]">
                              {r.ColorName || r.color_name || "—"}
                            </td>
                            <td className="py-2 pr-3 tabular-nums">
                              {r.PriceINR || r.price_inr || "—"}
                            </td>
                            <td className="py-2 tabular-nums">
                              {r.StockQty || r.stock_qty || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap justify-end gap-3 border-t border-[#E7DED2] pt-4">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="min-h-10 cursor-pointer border border-[#E7DED2] bg-white px-5 py-2 text-xs font-semibold tracking-[0.14em] text-[#695B53] uppercase hover:border-[#461D28]"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={importingBulk || parsedCsvRows.length === 0}
                  onClick={() => void handleBulkImportSubmit()}
                  className="min-h-10 cursor-pointer border border-[#31121B] bg-[#461D28] px-6 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase hover:bg-[#31121B] disabled:opacity-50"
                >
                  {importingBulk
                    ? "Importing SKUs..."
                    : `Import ${parsedCsvRows.length} Row(s)`}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
