export function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => new Array(n + 1).fill(0));
  for (let i=0;i<=m;i++) dp[i][0]=i;
  for (let j=0;j<=n;j++) dp[0][j]=j;
  for (let i=1;i<=m;i++){
    const ca=a.charCodeAt(i-1);
    for (let j=1;j<=n;j++){
      const cb=b.charCodeAt(j-1);
      const cost = (ca===cb)?0:1;
      dp[i][j] = Math.min(
        dp[i-1][j]+1,  // del
        dp[i][j-1]+1,  // ins
        dp[i-1][j-1]+cost // sub
      );
    }
  }
  return dp[m][n];
}
export function similarity(a:string,b:string){
  a=a.trim().toLowerCase(); b=b.trim().toLowerCase();
  if (!a||!b) return 0;
  const d = levenshtein(a,b);
  return 1 - (d / Math.max(a.length, b.length));
}
