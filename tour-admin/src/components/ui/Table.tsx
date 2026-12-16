import { useMemo, useRef, useState, type ReactNode } from "react";
import { useIsMobile } from "@/hooks/useBreakpoint";
import { DataCard, type DataCardField } from "./DataCard";
import { Pagination } from "./Pagination";

export const DEFAULT_MOBILE_CARD_PAGE_SIZE = 10;
export const DEFAULT_DESKTOP_PAGE_SIZE = 25;

export interface TableRow {
  key: string;
  cells: ReactNode[];
}

function getScrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

function headerLabel(header: ReactNode): ReactNode {
  if (typeof header === "string" || typeof header === "number") {
    return header;
  }
  return "—";
}

function buildAutoMobileCard(
  row: TableRow,
  headers: ReactNode[],
  hiddenIndexes: Set<number>,
): ReactNode {
  const visibleEntries = row.cells
    .map((cell, index) => ({ cell, index, header: headers[index] }))
    .filter(({ index }) => !hiddenIndexes.has(index));

  if (visibleEntries.length === 0) {
    return null;
  }

  const actionsIndex = visibleEntries.length - 1;
  const lastHeader = headerLabel(visibleEntries[actionsIndex]?.header);
  const isActionsColumn =
    typeof lastHeader === "string" && lastHeader.toLowerCase() === "acciones";

  const dataEntries = isActionsColumn ? visibleEntries.slice(0, -1) : visibleEntries;
  const actionsCell = isActionsColumn ? visibleEntries[actionsIndex]?.cell : undefined;

  const fields: DataCardField[] = dataEntries.map(({ header, cell }) => ({
    label: headerLabel(header),
    value: cell,
  }));

  const titleField = fields[0];
  const restFields = fields.slice(1);

  return (
    <DataCard
      key={row.key}
      title={titleField?.value}
      fields={titleField ? restFields : fields}
      actions={actionsCell}
    />
  );
}

export function Table({
  headers,
  rows,
  emptyMessage = "No hay registros para mostrar.",
  renderMobileCard,
  mobileHiddenColumnIndexes = [],
  mobilePageSize = DEFAULT_MOBILE_CARD_PAGE_SIZE,
  desktopPageSize = DEFAULT_DESKTOP_PAGE_SIZE,
  enableMobilePagination = true,
  enableDesktopPagination = true,
  renderMobileToolbar,
}: {
  headers: ReactNode[];
  rows: Array<Array<ReactNode> | TableRow>;
  emptyMessage?: string;
  renderMobileCard?: (row: TableRow) => ReactNode;
  mobileHiddenColumnIndexes?: number[];
  mobilePageSize?: number;
  desktopPageSize?: number;
  enableMobilePagination?: boolean;
  enableDesktopPagination?: boolean;
  renderMobileToolbar?: (visibleRowKeys: string[]) => ReactNode;
}) {
  const isMobile = useIsMobile();
  const containerRef = useRef<HTMLDivElement>(null);
  const [pageState, setPageState] = useState({ signature: "", isMobile: false, page: 1 });

  const normalizedRows = useMemo(
    () =>
      rows.map((row, rowIndex) => (Array.isArray(row) ? { key: `row-${rowIndex}`, cells: row } : row)),
    [rows],
  );

  const rowKeysSignature = useMemo(() => normalizedRows.map((row) => row.key).join("|"), [normalizedRows]);
  const hiddenIndexes = new Set(mobileHiddenColumnIndexes);
  const pageSize = isMobile ? mobilePageSize : desktopPageSize;
  const paginationEnabled =
    pageSize > 0 &&
    normalizedRows.length > pageSize &&
    (isMobile ? enableMobilePagination : enableDesktopPagination);
  const totalPages = paginationEnabled ? Math.ceil(normalizedRows.length / pageSize) : 1;
  const currentPage =
    pageState.signature === rowKeysSignature && pageState.isMobile === isMobile
      ? Math.min(pageState.page, totalPages)
      : 1;

  const pageRows = useMemo(() => {
    if (!paginationEnabled) {
      return normalizedRows;
    }
    const start = (currentPage - 1) * pageSize;
    return normalizedRows.slice(start, start + pageSize);
  }, [currentPage, normalizedRows, pageSize, paginationEnabled]);

  const visibleRowKeys = useMemo(() => pageRows.map((row) => row.key), [pageRows]);

  const handlePageChange = (page: number) => {
    setPageState({ signature: rowKeysSignature, isMobile, page });
    containerRef.current?.scrollIntoView({ behavior: getScrollBehavior(), block: "start" });
  };

  if (isMobile) {
    return (
      <div ref={containerRef}>
        {renderMobileToolbar && normalizedRows.length > 0 ? (
          <div className="mb-3">{renderMobileToolbar(visibleRowKeys)}</div>
        ) : null}

        <div className="space-y-3">
          {pageRows.length > 0 ? (
            pageRows.map((row) =>
              renderMobileCard ? renderMobileCard(row) : buildAutoMobileCard(row, headers, hiddenIndexes),
            )
          ) : (
            <p className="rounded-lg border border-separator bg-card px-3 py-6 text-center text-sm text-content-secondary">
              {emptyMessage}
            </p>
          )}
        </div>

        {paginationEnabled ? (
          <Pagination
            className="mt-3"
            currentPage={currentPage}
            onPageChange={handlePageChange}
            pageSize={pageSize}
            totalItems={normalizedRows.length}
            totalPages={totalPages}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div ref={containerRef}>
      <div className="max-w-full overflow-x-auto rounded-lg border border-separator">
        <table className="min-w-full bg-card text-left text-sm md:table-fixed">
          <thead className="border-b border-separator bg-card-muted">
            <tr>
              {headers.map((header, index) => (
                <th
                  key={`header-${index}`}
                  className="whitespace-normal px-3 py-2 font-semibold text-content md:whitespace-nowrap"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.length > 0 ? (
              pageRows.map((row) => (
                <tr key={row.key} className="border-t border-separator odd:bg-card even:bg-card-muted hover:bg-accent/10">
                  {row.cells.map((cell, cellIndex) => (
                    <td key={`${row.key}-cell-${cellIndex}`} className="break-words px-3 py-2 align-middle text-content">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-3 py-6 text-center text-sm text-content-secondary" colSpan={headers.length}>
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {paginationEnabled ? (
        <Pagination
          className="mt-3"
          currentPage={currentPage}
          onPageChange={handlePageChange}
          pageSize={pageSize}
          totalItems={normalizedRows.length}
          totalPages={totalPages}
        />
      ) : null}
    </div>
  );
}
