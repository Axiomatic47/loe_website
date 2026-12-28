// src/components/DownloadAllPDFs.tsx — every PDF of a case or an article as ZIP.
//
// The files are packed in the visitor's own browser, so the size matters: the
// D.D.C. case is 448 files and about 1 GB. The button says the size, the ZIP is
// saved in parts of about 200 MB (each part leaves memory before the next one is
// fetched), the files are stored as they are (a PDF is already compressed), and
// the closing word counts what was really saved.
import { useEffect, useRef, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';

const PART_BYTES = 200 * 1024 * 1024;

interface Section {
  title: string;
  pdf_file?: string;
}

interface DownloadAllPDFsProps {
  sections: Section[];
  compositionTitle: string;
  /** size of all the PDFs together, measured at build time */
  totalBytes?: number;
}

const sizeWords = (bytes: number) =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes >= 1e6 ? `${Math.round(bytes / 1e6)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`;

export default function DownloadAllPDFs({ sections, compositionTitle, totalBytes }: DownloadAllPDFsProps) {
  const [progress, setProgress] = useState<number | null>(null);
  const running = useRef<AbortController | null>(null);
  const { toast } = useToast();
  // a visitor who leaves the page does not go on downloading it
  useEffect(() => () => running.current?.abort(), []);

  const files = sections.filter((section): section is Section & { pdf_file: string } => Boolean(section.pdf_file));
  const parts = totalBytes && totalBytes > PART_BYTES;

  // Archive name derives from the composition title, e.g.
  // "Kirchner v. Johnson et al. - Case Documents" → "Kirchner-v-Johnson-et-al-Case-Documents"
  const archiveName =
    compositionTitle.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'Documents';

  const downloadAllPDFs = async () => {
    const control = new AbortController();
    running.current = control;
    setProgress(0);
    const missed: string[] = [];
    let saved = 0, part = 0, held = 0, inPart = 0;

    try {
      // the zip library comes with the press, not with every page that shows the button
      const [{ default: JSZip }, { default: fileSaver }] = await Promise.all([import('jszip'), import('file-saver')]);
      let zip = new JSZip();
      const savePart = async (last: boolean) => {
        if (inPart === 0) return;
        part += 1;
        const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
        if (control.signal.aborted) return;
        fileSaver.saveAs(blob, last && part === 1 ? `${archiveName}.zip` : `${archiveName}-part-${part}.zip`);
        saved += inPart;
        zip = new JSZip();
        held = 0;
        inPart = 0;
      };

      for (let i = 0; i < files.length; i++) {
        const { title, pdf_file } = files[i];
        try {
          const response = await fetch(pdf_file, { signal: control.signal });
          if (!response.ok) throw new Error(`${response.status}`);
          const blob = await response.blob();
          zip.file(`${archiveName}/${pdf_file.split('/').pop()?.split('?')[0] || `document-${i + 1}.pdf`}`, blob);
          held += blob.size;
          inPart += 1;
        } catch (error) {
          if (control.signal.aborted) return;
          console.error(`Failed to download ${title}:`, error);
          missed.push(title);
        }
        setProgress(Math.round(((i + 1) / files.length) * 100));
        if (held >= PART_BYTES) await savePart(i === files.length - 1);
      }
      await savePart(true);
      if (control.signal.aborted) return;

      const inParts = part > 1 ? ` in ${part} ZIP files` : '';
      if (saved === 0) {
        toast({ title: 'Download failed', description: 'None of the documents could be fetched. Try again in a moment.', variant: 'destructive' });
      } else if (missed.length > 0) {
        toast({
          title: `${saved} of ${files.length} documents saved${inParts}`,
          description: `Not included: ${missed.slice(0, 3).join('; ')}${missed.length > 3 ? ` and ${missed.length - 3} more` : ''}. Open these from their own pages.`,
          variant: 'destructive',
        });
      } else {
        toast({ title: 'Download complete', description: `${saved} document${saved === 1 ? '' : 's'} saved${inParts}.` });
      }
    } catch (error) {
      if (control.signal.aborted) return;
      console.error('Error creating ZIP:', error);
      toast({
        title: 'Download failed',
        description: saved > 0
          ? `The package could not be finished: ${saved} of ${files.length} documents were saved.`
          : 'The package could not be made. The documents can be downloaded one by one from their pages.',
        variant: 'destructive',
      });
    } finally {
      if (!control.signal.aborted) setProgress(null);
    }
  };

  return (
    <Button
      onClick={downloadAllPDFs}
      disabled={progress !== null || files.length === 0}
      className="bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
      size="lg"
      title={parts ? 'Saved as several ZIP files of about 200 MB each; your browser may ask once to allow them' : undefined}
    >
      {progress !== null ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Downloading... {progress}%
        </>
      ) : (
        <>
          <Download className="mr-2 h-4 w-4" />
          Download All PDFs ({files.length} {files.length === 1 ? 'file' : 'files'}{totalBytes ? `, ${sizeWords(totalBytes)}` : ''})
        </>
      )}
    </Button>
  );
}
