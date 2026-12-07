import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatCorrelativo } from './parts';

/**
 * Genera y descarga un PDF corporativo de REP para Cotización Formal o Nota de Entrega / Venta.
 */
export function generateRepDocumentPDF({
  tipo,
  numeroDocumento,
  fecha = new Date(),
  cliente = {},
  items = [],
  notas = '',
}) {
  const isVenta = tipo === 'VENTA';
  const docTitle = isVenta ? 'NOTA DE ENTREGA / VENTA' : 'COTIZACIÓN FORMAL';
  const correlativo = numeroDocumento ? formatCorrelativo(numeroDocumento) : 'BORRADOR';

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Encabezado oscuro corporativo REP
  doc.setFillColor(31, 41, 55); // #1F2937
  doc.rect(0, 0, pageWidth, 34, 'F');

  // Franja roja inferior del header
  doc.setFillColor(227, 30, 36); // #E31E24
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('REP — Rodriguez Equipment Parts', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Repuestos Diésel OEM & Aftermarket Premium | Maracaibo, Edo. Zulia', 14, 22);
  doc.text('WhatsApp: +58 414 675 4699 | ventas@reppartsve.com | reppartsve.com', 14, 27);

  // Badge de Tipo de Documento
  doc.setFillColor(227, 30, 36);
  doc.roundedRect(pageWidth - 78, 8, 64, 18, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(docTitle, pageWidth - 46, 15.5, { align: 'center' });
  doc.setFontSize(8.5);
  doc.text(`#${correlativo}`, pageWidth - 46, 22, { align: 'center' });

  // Datos del Cliente
  doc.setTextColor(31, 41, 55);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('DATOS DEL CLIENTE / EQUIPO', 14, 46);

  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 49, pageWidth - 28, 24, 2, 2);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const fechaStr = new Date(fecha).toLocaleDateString('es-VE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  doc.text(`Cliente / Empresa: ${cliente.nombre || 'N/A'}`, 18, 56);
  doc.text(`RIF / C.I.: ${cliente.rif || 'N/A'}`, 18, 62);
  doc.text(`Teléfono: ${cliente.telefono || 'N/A'}`, 18, 68);

  doc.text(`Fecha: ${fechaStr}`, pageWidth / 2 + 6, 56);
  doc.text(`Serial / Motor: ${cliente.motor_serial || 'N/A'}`, pageWidth / 2 + 6, 62);
  doc.text(`Tipo: ${isVenta ? 'VENTA CONFIRMADA' : 'PRESUPUESTO REFERENCIAL'}`, pageWidth / 2 + 6, 68);

  // Tabla de Ítems
  const rows = items.map((item, idx) => {
    const qty = Number(item.cantidad || 1);
    const price = Number(item.precio_unitario || 0);
    const subtotal = qty * price;
    return [
      idx + 1,
      item.part_number || '',
      item.nombre || '',
      qty,
      `$${price.toFixed(2)}`,
      `$${subtotal.toFixed(2)}`,
    ];
  });

  const total = items.reduce(
    (sum, item) => sum + Number(item.cantidad || 1) * Number(item.precio_unitario || 0),
    0
  );

  autoTable(doc, {
    startY: 80,
    head: [['#', 'N° Parte OEM', 'Descripción', 'Cant.', 'P. Unit (USD)', 'Subtotal (USD)']],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: [31, 41, 55],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [31, 41, 55],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 32, fontStyle: 'bold' },
      3: { cellWidth: 15, halign: 'center' },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = (doc.lastAutoTable?.finalY || 120) + 8;

  // Total
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(pageWidth - 78, finalY, 64, 14, 2, 2, 'F');
  doc.setDrawColor(227, 30, 36);
  doc.roundedRect(pageWidth - 78, finalY, 64, 14, 2, 2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(227, 30, 36);
  doc.text(`TOTAL: $${total.toFixed(2)}`, pageWidth - 46, finalY + 9, { align: 'center' });

  // Notas
  doc.setTextColor(75, 85, 99);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  if (notas) {
    doc.text(`Observaciones: ${notas}`, 14, finalY + 6, { maxWidth: pageWidth - 100 });
  }

  const footerY = doc.internal.pageSize.getHeight() - 16;
  doc.setDrawColor(226, 232, 240);
  doc.line(14, footerY - 4, pageWidth - 14, footerY - 4);
  doc.setFontSize(8);
  doc.text(
    isVenta
      ? 'Documento emitido como Nota de Entrega / Venta. Inventario descontado en sistema REP.'
      : 'Cotización válida por 48 horas sujeta a disponibilidad de inventario en almacén Maracaibo.',
    pageWidth / 2,
    footerY + 2,
    { align: 'center' }
  );

  const safeNum = String(correlativo).replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = isVenta ? `REP-VENTA-${safeNum}.pdf` : `REP-COTIZACION-${safeNum}.pdf`;
  doc.save(filename);
}
