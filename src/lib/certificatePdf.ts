// A single-page A4 PDF with a JPEG image. No third-party service, network
// export, or additional dependency; UTF-8 text is rendered with browser shaping.
export function jpegCertificatePdf(jpeg:Uint8Array,width:number,height:number):Blob{
 const encoder=new TextEncoder(),parts:BlobPart[]=[],offsets=[0];let size=0;
 const add=(s:string|Uint8Array)=>{const b=typeof s==="string"?encoder.encode(s):s;const copy=new Uint8Array(b.length);copy.set(b);parts.push(copy.buffer);size+=copy.length;};
 const obj=(id:number,content:string)=>{offsets[id]=size;add(id+" 0 obj\n"+content+"\nendobj\n");};
 add("%PDF-1.4\n");
 obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
 obj(2,"<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
 obj(3,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
 offsets[4]=size;add("4 0 obj\n<< /Type /XObject /Subtype /Image /Width "+width+" /Height "+height+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+jpeg.length+" >>\nstream\n");add(jpeg);add("\nendstream\nendobj\n");
 const command="q\n841.89 0 0 595.28 0 0 cm\n/Im0 Do\nQ\n";
 obj(5,"<< /Length "+encoder.encode(command).length+" >>\nstream\n"+command+"endstream");
 const xref=size;add("xref\n0 6\n0000000000 65535 f \n");for(let i=1;i<=5;i++)add(String(offsets[i]).padStart(10,"0")+" 00000 n \n");
 add("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");return new Blob(parts,{type:"application/pdf"});
}
