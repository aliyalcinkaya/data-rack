
interface LegendItem {
  color: string;
  label: string;
}

interface DownloadFlowImageOptions {
  /** Filename prefix, e.g. "data-flow" or "pipeline-graph" */
  filenamePrefix: string;
  /** Legend items to display in the footer */
  legendItems: LegendItem[];
  /** Output format. Defaults to "png". */
  format?: 'png' | 'pdf';
  /**
   * Capture a fixed region of the flow instead of whatever the viewport
   * currently shows — e.g. the whole graph at 1:1, off-screen parts included.
   * `x`/`y`/`width`/`height` are flow coordinates.
   */
  region?: { x: number; y: number; width: number; height: number };
  /** Render scale. Defaults to 4; lower it for large regions. */
  pixelRatio?: number;
  /** Text in the bottom-left of the exported frame. */
  footerText?: string;
}

/**
 * Captures the current ReactFlow viewport as a PNG or PDF with a branded
 * frame, "Created with Vendo" footer, and status legend.
 *
 * Shared between the data-studio canvas and pipeline graph.
 */
export async function downloadReactFlowImage({
  filenamePrefix,
  legendItems,
  format = 'png',
  region,
  pixelRatio = 4,
  footerText = 'Created with Vendo',
}: DownloadFlowImageOptions): Promise<void> {
  const element = document.querySelector(
    '.react-flow__viewport',
  ) as HTMLElement;
  if (!element) return;

  try {
    const htmlToImage = await import('html-to-image');

    // Store original styles to restore after export
    const nodeCards = element.querySelectorAll('.bg-card');
    const originalStyles: { el: HTMLElement; style: string }[] = [];
    nodeCards.forEach((card) => {
      const el = card as HTMLElement;
      originalStyles.push({ el, style: el.getAttribute('style') || '' });
      el.style.boxShadow = 'none';
      el.style.border = '1px solid hsl(var(--border))';
      el.style.backgroundColor = 'hsl(var(--card))';
    });

    const edgePaths = element.querySelectorAll('.react-flow__edge path');
    const originalEdgeStyles: { el: SVGElement; style: string }[] = [];
    edgePaths.forEach((path) => {
      const el = path as SVGElement;
      originalEdgeStyles.push({
        el,
        style: el.getAttribute('style') || '',
      });
      el.style.strokeWidth = '2';
    });

    // Convert images to data URLs for export
    const images = element.querySelectorAll('img');
    const originalSrcs: { img: HTMLImageElement; src: string }[] = [];
    await Promise.all(
      Array.from(images).map(async (img) => {
        if (img.src.startsWith('data:')) return;
        originalSrcs.push({ img, src: img.src });
        try {
          const response = await fetch(img.src);
          const blob = await response.blob();
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
          img.src = dataUrl;
        } catch {
          // Keep original src if fetch fails
        }
      }),
    );

    const dataUrl = await htmlToImage.toPng(element, {
      backgroundColor: '#f9f9f9',
      quality: 1,
      pixelRatio,
      ...(region
        ? {
            width: region.width,
            height: region.height,
            style: {
              width: `${region.width}px`,
              height: `${region.height}px`,
              transform: `translate(${-region.x}px, ${-region.y}px) scale(1)`,
            },
          }
        : {}),
      filter: (node: Element) => {
        const className = node.className?.toString() || '';
        return (
          !className.includes('react-flow__controls') &&
          !className.includes('react-flow__minimap')
        );
      },
    });

    // Restore styles
    originalStyles.forEach(({ el, style }) => el.setAttribute('style', style));
    originalEdgeStyles.forEach(({ el, style }) =>
      el.setAttribute('style', style),
    );
    originalSrcs.forEach(({ img, src }) => {
      img.src = src;
    });

    // Create final image with frame and branding
    const flowImg = new Image();
    flowImg.onload = async () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      const frameWidth = 2;
      const borderRadius = 16;
      const footerHeight = 60;
      const padding = 20;

      canvas.width = flowImg.width + frameWidth * 2 + padding * 2;
      canvas.height =
        flowImg.height + footerHeight + frameWidth * 2 + padding * 2;

      if (ctx) {
        const drawRoundedRect = (
          x: number,
          y: number,
          w: number,
          h: number,
          r: number,
        ) => {
          ctx.beginPath();
          ctx.moveTo(x + r, y);
          ctx.lineTo(x + w - r, y);
          ctx.quadraticCurveTo(x + w, y, x + w, y + r);
          ctx.lineTo(x + w, y + h - r);
          ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
          ctx.lineTo(x + r, y + h);
          ctx.quadraticCurveTo(x, y + h, x, y + h - r);
          ctx.lineTo(x, y + r);
          ctx.quadraticCurveTo(x, y, x + r, y);
          ctx.closePath();
        };

        ctx.fillStyle = '#d1d5db';
        drawRoundedRect(0, 0, canvas.width, canvas.height, borderRadius);
        ctx.fill();

        ctx.fillStyle = '#f9f9f9';
        drawRoundedRect(
          frameWidth,
          frameWidth,
          canvas.width - frameWidth * 3,
          canvas.height - frameWidth * 3,
          borderRadius - frameWidth,
        );
        ctx.fill();

        ctx.drawImage(flowImg, frameWidth + padding, frameWidth + padding);

        const footerY = frameWidth + padding + flowImg.height;

        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 0;
        ctx.beginPath();
        ctx.moveTo(frameWidth + padding, footerY);
        ctx.lineTo(canvas.width - frameWidth - padding, footerY);
        ctx.stroke();

        const loadImageAsDataUrl = async (
          url: string,
        ): Promise<HTMLImageElement> => {
          const response = await fetch(url);
          const blob = await response.blob();
          const dataUrlStr = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
          return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = dataUrlStr;
          });
        };

        ctx.fillStyle = '#6b7280';
        ctx.font = '500 24px Inter, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          footerText,
          frameWidth + padding + 20,
          footerY + footerHeight / 2,
        );

        // Legend on right side
        ctx.font = '400 24px Inter, system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        const legendY = footerY + footerHeight / 2;

        let totalLegendWidth = 0;
        const legendSpacing = 28;
        legendItems.forEach((item) => {
          totalLegendWidth +=
            12 + 12 + ctx.measureText(item.label).width + legendSpacing;
        });

        let legendX =
          canvas.width - frameWidth - padding - totalLegendWidth - 20;
        legendItems.forEach((item) => {
          ctx.beginPath();
          ctx.arc(legendX + 5, legendY, 5, 0, Math.PI * 2);
          ctx.fillStyle = item.color;
          ctx.fill();
          ctx.fillStyle = '#6b7280';
          ctx.textAlign = 'left';
          ctx.fillText(item.label, legendX + 16, legendY);
          legendX += 18 + ctx.measureText(item.label).width + legendSpacing;
        });

        const datestamp = new Date().toISOString().split('T')[0];

        if (format === 'pdf') {
          // Import the explicit ESM build so bundlers don't pick jspdf's
          // Node entry, which pulls in fflate's Node worker code.
          const jspdfModule = (await import(
            // @ts-expect-error -- subpath import has no type declarations
            'jspdf/dist/jspdf.es.min.js'
          )) as typeof import('jspdf');
          const { jsPDF } = jspdfModule;
          const orientation =
            canvas.width >= canvas.height ? 'landscape' : 'portrait';
          const pdf = new jsPDF({
            orientation,
            unit: 'px',
            format: [canvas.width, canvas.height],
            hotfixes: ['px_scaling'],
          });
          const pngDataUrl = canvas.toDataURL('image/png', 1.0);
          pdf.addImage(
            pngDataUrl,
            'PNG',
            0,
            0,
            canvas.width,
            canvas.height,
            undefined,
            'FAST',
          );
          pdf.save(`${filenamePrefix}-${datestamp}.pdf`);
        } else {
          const finalDataUrl = canvas.toDataURL('image/png', 1.0);
          const link = document.createElement('a');
          link.download = `${filenamePrefix}-${datestamp}.png`;
          link.href = finalDataUrl;
          link.click();
        }
      }
    };
    flowImg.src = dataUrl;
  } catch (err) {
    console.warn('Download failed:', err);
    alert(
      format === 'pdf'
        ? 'PDF download failed. Make sure jspdf is installed.'
        : 'PNG download failed. Make sure html-to-image is installed.',
    );
  }
}
