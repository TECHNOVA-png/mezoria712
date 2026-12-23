type CertificatePdfInput = {
  studentName: string;
  courseTitle: string;
  certificateCode: string;
  issuedAt: string;
  founderName: string;
  verificationUrl: string;
};

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not render certificate PDF.')), 'image/jpeg', 0.96);
  });
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function makePdf(jpeg: Uint8Array, width: number, height: number): Blob {
  const encoder = new TextEncoder();
  const pageContent = encoder.encode('q 842 0 0 595 0 0 cm /Im0 Do Q\n');
  const objects: Uint8Array[] = [
    encoder.encode('<< /Type /Catalog /Pages 2 0 R >>'),
    encoder.encode('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    encoder.encode('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'),
    concatBytes([
      encoder.encode(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`),
      jpeg,
      encoder.encode('\nendstream'),
    ]),
    concatBytes([encoder.encode(`<< /Length ${pageContent.length} >>\nstream\n`), pageContent, encoder.encode('endstream')]),
  ];
  const chunks: Uint8Array[] = [encoder.encode('%PDF-1.4\n')];
  const offsets = [0];
  let position = chunks[0].length;
  objects.forEach((object, index) => {
    offsets.push(position);
    const wrapped = concatBytes([
      encoder.encode(`${index + 1} 0 obj\n`), object, encoder.encode('\nendobj\n'),
    ]);
    chunks.push(wrapped);
    position += wrapped.length;
  });
  const xrefOffset = position;
  const xref = ['xref', `0 ${objects.length + 1}`, '0000000000 65535 f '];
  for (const offset of offsets.slice(1)) xref.push(`${String(offset).padStart(10, '0')} 00000 n `);
  xref.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  chunks.push(encoder.encode(xref.join('\n')));
  const bytes = concatBytes(chunks);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type: 'application/pdf' });
}

export async function downloadCertificatePdf(input: CertificatePdfInput): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 1800;
  canvas.height = 1273;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser could not prepare the certificate PDF.');

  const w = canvas.width;
  const h = canvas.height;
  context.fillStyle = '#fbf7ef';
  context.fillRect(0, 0, w, h);
  context.strokeStyle = '#4B1024';
  context.lineWidth = 10;
  context.strokeRect(42, 42, w - 84, h - 84);
  context.strokeStyle = '#c5a477';
  context.lineWidth = 2;
  context.strokeRect(62, 62, w - 124, h - 124);

  context.textAlign = 'center';
  context.fillStyle = '#4B1024';
  context.font = '700 66px Georgia, serif';
  context.fillText('MEZORIA', w / 2, 190);
  context.fillStyle = '#9b7954';
  context.font = '600 25px Arial, sans-serif';
  context.letterSpacing = '8px';
  context.fillText('CERTIFICATE OF COMPLETION', w / 2, 255);
  context.letterSpacing = '0px';
  context.fillStyle = '#21151a';
  context.font = 'italic 92px Georgia, serif';
  context.fillText('Certificate', w / 2, 390);
  context.fillStyle = '#65575b';
  context.font = '32px Arial, sans-serif';
  context.fillText('This certificate is proudly presented to', w / 2, 485);

  context.fillStyle = '#4B1024';
  context.font = '700 68px Georgia, serif';
  const name = input.studentName || 'MEZORIA Learner';
  context.fillText(name.length > 36 ? name.slice(0, 33) + '…' : name, w / 2, 590, 1450);
  context.strokeStyle = '#c5a477';
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(390, 625);
  context.lineTo(1410, 625);
  context.stroke();

  context.fillStyle = '#65575b';
  context.font = '30px Arial, sans-serif';
  context.fillText('for successfully completing the learning programme', w / 2, 700);
  context.fillStyle = '#21151a';
  context.font = '700 44px Georgia, serif';
  const course = input.courseTitle || 'MÉZORIA Academy Programme';
  context.fillText(course.length > 58 ? course.slice(0, 55) + '…' : course, w / 2, 775, 1450);
  context.fillStyle = '#65575b';
  context.font = '26px Arial, sans-serif';
  context.fillText('Issued by MEZORIA Academy', w / 2, 845);

  const bottomY = 1035;
  context.textAlign = 'left';
  context.fillStyle = '#21151a';
  context.font = '600 25px Arial, sans-serif';
  context.fillText(input.founderName || 'MEZORIA Founder', 170, bottomY);
  context.fillStyle = '#8c747b';
  context.font = '20px Arial, sans-serif';
  context.fillText('FOUNDER · MEZORIA', 170, bottomY + 38);
  context.textAlign = 'center';
  context.fillStyle = '#8c747b';
  context.font = '19px Arial, sans-serif';
  context.fillText('DATE ISSUED', w / 2, bottomY - 30);
  context.fillStyle = '#21151a';
  context.font = '600 25px Arial, sans-serif';
  context.fillText(new Date(input.issuedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }), w / 2, bottomY + 8);
  context.fillStyle = '#8c747b';
  context.font = '19px Arial, sans-serif';
  context.fillText('CERTIFICATE ID', w / 2, bottomY + 48);
  context.fillStyle = '#21151a';
  context.font = '600 21px Arial, sans-serif';
  context.fillText(input.certificateCode, w / 2, bottomY + 82);

  context.textAlign = 'right';
  context.fillStyle = '#4B1024';
  context.font = '600 22px Arial, sans-serif';
  context.fillText('VERIFY ONLINE', w - 170, bottomY - 5);
  context.fillStyle = '#65575b';
  context.font = '16px Arial, sans-serif';
  context.fillText('Official certificate register', w - 170, bottomY + 30);
  context.fillText(input.verificationUrl.slice(0, 58), w - 170, bottomY + 60);

  context.textAlign = 'center';
  context.fillStyle = '#9b7954';
  context.font = '600 18px Arial, sans-serif';
  context.fillText('LEARN  ·  CREATE  ·  GROW', w / 2, 1195);

  const image = new Uint8Array(await (await canvasBlob(canvas)).arrayBuffer());
  const pdf = makePdf(image, canvas.width, canvas.height);
  const objectUrl = URL.createObjectURL(pdf);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `MEZORIA-Certificate-${input.certificateCode}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
