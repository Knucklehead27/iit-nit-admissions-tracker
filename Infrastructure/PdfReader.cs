using System.Diagnostics;

namespace AdmissionsTracker.Services;

public static class PdfReader
{
    public static bool OcrAvailable => File.Exists("/usr/bin/tesseract") && File.Exists("/usr/bin/pdftoppm");
    private static readonly SemaphoreSlim OcrSlot = new(1);

    private static async Task<string> Run(string file, CancellationToken token, params string[] args)
    {
        using var process = new Process { StartInfo = new ProcessStartInfo(file)
            { UseShellExecute=false, RedirectStandardOutput=true, RedirectStandardError=true } };
        process.StartInfo.Environment["OMP_THREAD_LIMIT"]="1";
        foreach (var arg in args) process.StartInfo.ArgumentList.Add(arg);
        process.Start();
        try
        {
            var errors=process.StandardError.ReadToEndAsync(token);
            var output=process.StandardOutput.ReadToEndAsync(token);
            await process.WaitForExitAsync(token);
            var value=await output;
            await errors;
            if(process.ExitCode!=0 || value.Length>1024*1024) throw new IOException("PDF processing failed or exceeded text limit");
            return value;
        }
        catch
        {
            if(!process.HasExited)process.Kill(true);
            throw;
        }
    }

    public static async Task<(string Text,bool UsedOcr)> Read(byte[] bytes,CancellationToken ct)
    {
        var dir=Directory.CreateTempSubdirectory("admissions-").FullName;
        var path=Path.Combine(dir,"notice.pdf");
        try
        {
            await File.WriteAllBytesAsync(path,bytes,ct);
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(TimeSpan.FromSeconds(15));
            var text=await Run("pdftotext",timeout.Token,"-layout","-f","1","-l","30",path,"-");
            var pages=text.Split('\f').ToList();
            if(pages.Count>1 && string.IsNullOrWhiteSpace(pages[^1]))pages.RemoveAt(pages.Count-1);
            var sparse=Enumerable.Range(0,pages.Count).Where(i=>pages[i].Count(char.IsLetterOrDigit)<80).ToArray();
            var used=false;
            if(OcrAvailable && sparse.Length>0)
            {
                await OcrSlot.WaitAsync(ct);
                try
                {
                    timeout.CancelAfter(TimeSpan.FromSeconds(35));
                    var prefix=Path.Combine(dir,"page");
                    foreach(var index in sparse.Take(3).Concat(sparse.TakeLast(2)).Distinct())
                    {
                        try
                        {
                            var n=(index+1).ToString();
                            await Run("/usr/bin/pdftoppm",timeout.Token,"-f",n,"-l",n,"-singlefile","-scale-to","1900","-gray","-png",path,prefix);
                            var recognized=await Run("/usr/bin/tesseract",timeout.Token,prefix+".png","stdout","-l","eng","--psm","6");
                            if(recognized.Count(char.IsLetterOrDigit)>pages[index].Count(char.IsLetterOrDigit))
                            {
                                pages[index]=recognized;
                                used=true;
                            }
                        }
                        catch(IOException){continue;}
                        catch(OperationCanceledException) when(!ct.IsCancellationRequested){break;}
                    }
                }
                finally { OcrSlot.Release(); }
            }
            var result=string.Join("\n",pages);
            if(NoticeExtractor.Clean(result).Length<35||result.Length>1024*1024)throw new IOException("No readable PDF text or extraction limit");
            return (result,used);
        }
        finally { Directory.Delete(dir,true); }
    }
}

