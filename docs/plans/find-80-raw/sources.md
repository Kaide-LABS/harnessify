# Sources, and how far they could be checked

Fetching pages was not possible here: arxiv.org, huggingface.co and minish.ai are closed to this environment. **No paper was opened.** What is marked S was seen only as an extract in a web search, and its numbers must be checked at the source before anybody relies on them. L was read in full here. M was measured here.

| topic | source | what it measured | what it says | seen |
|---|---|---|---|---|
| words against vectors | "Embeddings vs. Grep", arXiv 2611.20455 | file ranking, nDCG@10, ten Python projects | lead of vectors +0.121 over BM25 on chunks, +0.034 over tuned BM25 on whole files; identifiers guessed by a model give BM25 +0.11 to +0.19, the vector model only +0.03 to +0.07; both joined 0.551, vectors 0.533, BM25 0.432 (539 queries) | S; +0.121 and +0.034 from second-hand texts |
| vectors | HyperFL, arXiv 2608.02967 | the changed function among the first 10, its own benchmark | BM25 0.31, CodeRankEmbed 0.27, SweRankEmbed-Small 0.44 | S |
| vectors trained for finding | SweRank, arXiv 2505.07849 | SWE-bench Lite, function among the first 10 | SweRankEmbed-Small 74.45, CodeRankEmbed 58.76. Bug reports in Python, not questions | S |
| static vectors | model card of potion-code-16M-v2 (MIT, 16M numbers, 32 MB) | CoIR, nDCG@10 mean | 39.08 alone, 43.36 with BM25, BM25 42.31, CodeRankEmbed (137M) 59.14. On CosQA (questions in words): 24.36, BM25 18.75, CodeRankEmbed 35.92 | L (card in the npm package) |
| a finished tool | semble (MinishLab), its own benchmark, about 1,250 queries, 63 projects | nDCG@10 | 0.85 for BM25 with static vectors and ranking rules, 0.862 with CodeRankEmbed. By its makers; pages differ in the last digits | S |
| summaries | Meta-RAG, arXiv 2508.02611 | SWE-bench Lite, right place of a bug | files 84.67%, functions 53.0%, text 79.8% shorter. No comparison without summaries seen | S |
| summaries along the call graph | Code-Craft, arXiv 2504.08975 | five projects, 7,531 functions | up to 82% better first hit (relative, best case) | S |
| graph | LocAgent, arXiv 2503.09089 | an agent that walks calls and imports | the share due to the graph alone was not found | S |
| history | arXiv 2502.07067 | words of commits, then a neural ranking, for files of bug fixes | the size of the gain was not found | S |
| several forms, invented text | Query2doc, arXiv 2303.07678 | web questions, not code | BM25 +3% to +15% | S |
| long lists | "Lost in the Middle", arXiv 2307.03172 | answers from 20 to 30 texts, GPT-3.5 | worse if the right text is in the middle; later work does not always find it again | S |
| price of Haiku 5.5 | Claude API reference bundled with Claude Code, 2026-12-10 | | $0.10 in and $0.50 out for a million tokens; five times that if a prompt has over 100,000 tokens; batch at half price | L |

Models tried here were taken from packages on npm that carry the weights: `zvec-grep-potion-code-16m-v2-model` 0.1.0 (MIT), `kontexta-reranker-model` 1.1.0 (Apache-2.0: all-MiniLM-L6-v2 8 bit, 23 MB; ms-marco-MiniLM-L-6-v2, 91 MB), `impro-plugin-semantic-mute-model` 1.0.1 (bge-small-en-v1.5 8 bit, 34 MB, MIT), `isorite-model-granite` 1.0.0 (granite-embedding-small-english-r2 8 bit, 52 MB, Apache-2.0). Third parties packed them; the weights were not compared with the originals. SweRankEmbed and CodeRankEmbed, the best small ones for code by the extracts, could not be had here.
