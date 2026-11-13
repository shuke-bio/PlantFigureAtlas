# -*- coding: utf-8 -*-
"""图鉴采集目标：20+ 类植物组学分析，每类给一条 Europe PMC 检索式。

设计原则
--------
1. 只取开放获取（OPEN_ACCESS:y）且许可证可控的文献，图件才允许本地保存。
   公开版（可发布）只取 cc by / cc0；cc by-nc / cc by-nc-nd 等进 local_only。
2. 优先按被引次数排序，天然把高分期刊/高影响力论文排在前面。
3. 每类抓 24 篇文献，单篇最多取 8 张图，保证一个分析类型下有足够多的实例图可比。
"""

PLANT = (
    '(TITLE_ABS:"rice" OR TITLE_ABS:"Oryza sativa" OR TITLE_ABS:Arabidopsis '
    'OR TITLE_ABS:maize OR TITLE_ABS:"Zea mays" OR TITLE_ABS:wheat '
    'OR TITLE_ABS:"Triticum" OR TITLE_ABS:soybean OR TITLE_ABS:barley '
    'OR TITLE_ABS:sorghum OR TITLE_ABS:cotton OR TITLE_ABS:tomato '
    'OR TITLE_ABS:rapeseed OR TITLE_ABS:"Brassica" OR TITLE_ABS:potato '
    'OR TITLE_ABS:grape OR TITLE_ABS:apple OR TITLE_ABS:tea '
    'OR TITLE_ABS:cassava OR TITLE_ABS:millet OR TITLE_ABS:peanut '
    'OR TITLE_ABS:cucumber OR TITLE_ABS:"foxtail" OR TITLE_ABS:"orchardgrass")'
)

# id, 中文名, 英文名, 主题检索式, 单类目标文献数
TARGETS = [
    ("haplotype", "单倍型分析", "Haplotype analysis",
     '(TITLE_ABS:"haplotype analysis" OR TITLE_ABS:"haplotype diversity" '
     'OR TITLE_ABS:"haplotype block" OR TITLE_ABS:"haplotypes" '
     'OR TITLE_ABS:"haplotype-based" OR TITLE_ABS:"haplotype network")', 26),

    ("gwas", "全基因组关联分析 GWAS", "Genome-wide association study",
     '(TITLE_ABS:"genome-wide association" OR TITLE_ABS:"GWAS" '
     'OR TITLE_ABS:"association mapping")', 24),

    ("popstructure", "群体结构与遗传多样性", "Population structure & diversity",
     '(TITLE_ABS:"population structure" OR TITLE_ABS:"genetic diversity" '
     'OR TITLE_ABS:"population genetics" OR TITLE_ABS:"admixture")', 22),

    ("ld", "连锁不平衡与单倍型块", "Linkage disequilibrium",
     '(TITLE_ABS:"linkage disequilibrium" OR TITLE_ABS:"LD decay" '
     'OR TITLE_ABS:"LD block" OR TITLE_ABS:"haplotype block structure")', 16),

    ("selection", "选择清除与驯化", "Selective sweep & domestication",
     '(TITLE_ABS:"selective sweep" OR TITLE_ABS:"selection signature" '
     'OR TITLE_ABS:"domestication" OR TITLE_ABS:"artificial selection" '
     'OR TITLE_ABS:"Fst" OR TITLE_ABS:"XP-CLR")', 20),

    ("rnaseq", "转录组差异表达", "RNA-seq differential expression",
     '(TITLE_ABS:"transcriptome" OR TITLE_ABS:"RNA-seq" '
     'OR TITLE_ABS:"transcriptomic" OR TITLE_ABS:"differentially expressed genes")', 26),

    ("wgcna", "共表达网络 WGCNA", "Co-expression network",
     '(TITLE_ABS:"co-expression" OR TITLE_ABS:"WGCNA" '
     'OR TITLE_ABS:"weighted gene co-expression" OR TITLE_ABS:"coexpression network")', 18),

    ("enrichment", "功能富集分析", "Functional enrichment",
     '(TITLE_ABS:"GO enrichment" OR TITLE_ABS:"KEGG enrichment" '
     'OR TITLE_ABS:"gene set enrichment" OR TITLE_ABS:"GO and KEGG")', 16),

    ("genefamily", "基因家族鉴定与进化", "Gene family identification",
     '(TITLE_ABS:"gene family" OR TITLE_ABS:"genome-wide identification" '
     'OR TITLE_ABS:"family genes" OR TITLE_ABS:"gene family analysis")', 22),

    ("synteny", "共线性与泛基因组", "Synteny & pangenome",
     '(TITLE_ABS:"synteny" OR TITLE_ABS:"collinearity" OR TITLE_ABS:"pangenome" '
     'OR TITLE_ABS:"pan-genome" OR TITLE_ABS:"comparative genomics")', 18),

    ("qtl", "QTL 定位与图位克隆", "QTL mapping & fine mapping",
     '(TITLE_ABS:"QTL" OR TITLE_ABS:"quantitative trait locus" '
     'OR TITLE_ABS:"fine mapping" OR TITLE_ABS:"QTL mapping")', 22),

    ("colocal", "共定位与 eQTL", "Colocalization & eQTL",
     '(TITLE_ABS:"colocalization" OR TITLE_ABS:"co-localization" '
     'OR TITLE_ABS:"eQTL" OR TITLE_ABS:"expression QTL" OR TITLE_ABS:"TWAS")', 16),

    ("multiomics", "多组学联合分析", "Multi-omics integration",
     '(TITLE_ABS:"multi-omics" OR TITLE_ABS:"integrated transcriptome and metabolome" '
     'OR TITLE_ABS:"combined transcriptomic and metabolomic" '
     'OR TITLE_ABS:"multi-omics integration" OR TITLE_ABS:"integrated analysis")', 22),

    ("metabolome", "代谢组分析", "Metabolomics",
     '(TITLE_ABS:"metabolome" OR TITLE_ABS:"metabolomics" '
     'OR TITLE_ABS:"metabolite profiling" OR TITLE_ABS:"metabolic profiling")', 20),

    ("proteome", "蛋白质组与修饰组", "Proteomics",
     '(TITLE_ABS:"proteome" OR TITLE_ABS:"proteomics" '
     'OR TITLE_ABS:"phosphoproteome" OR TITLE_ABS:"ubiquitinome")', 16),

    ("epigenome", "表观组与染色质", "Epigenomics & chromatin",
     '(TITLE_ABS:"DNA methylation" OR TITLE_ABS:"ChIP-seq" OR TITLE_ABS:"ATAC-seq" '
     'OR TITLE_ABS:"epigenome" OR TITLE_ABS:"histone modification")', 18),

    ("singlecell", "单细胞转录组", "Single-cell transcriptomics",
     '(TITLE_ABS:"single-cell" OR TITLE_ABS:"scRNA-seq" '
     'OR TITLE_ABS:"single cell transcriptome")', 18),

    ("spatial", "空间转录组", "Spatial transcriptomics",
     '(TITLE_ABS:"spatial transcriptomics" OR TITLE_ABS:"spatial transcriptome" '
     'OR TITLE_ABS:"spatially resolved")', 14),

    ("phenomics", "表型组与农艺性状", "Phenomics & agronomic traits",
     '(TITLE_ABS:"phenotypic" OR TITLE_ABS:"phenomics" '
     'OR TITLE_ABS:"high-throughput phenotyping" OR TITLE_ABS:"yield traits")', 22),

    ("gblup", "基因组选择与预测", "Genomic selection",
     '(TITLE_ABS:"genomic selection" OR TITLE_ABS:"genomic prediction" '
     'OR TITLE_ABS:"GBLUP" OR TITLE_ABS:"prediction accuracy")', 18),

    ("gxe", "基因型×环境互作", "Genotype by environment",
     '(TITLE_ABS:"genotype by environment" OR TITLE_ABS:"GGE biplot" '
     'OR TITLE_ABS:"AMMI" OR TITLE_ABS:"multi-environment" '
     'OR TITLE_ABS:"stability analysis")', 14),

    ("timeseries", "时序与胁迫响应", "Time-course & stress response",
     '(TITLE_ABS:"time-course" OR TITLE_ABS:"time series" '
     'OR TITLE_ABS:"stress response" OR TITLE_ABS:"expression dynamics")', 20),

    ("kaks", "分子进化与 Ka/Ks", "Molecular evolution",
     '(TITLE_ABS:"Ka/Ks" OR TITLE_ABS:"positive selection" '
     'OR TITLE_ABS:"molecular evolution" OR TITLE_ABS:"phylogenetic analysis")', 18),

    ("mirna", "miRNA 与小 RNA", "miRNA & small RNA",
     '(TITLE_ABS:"miRNA" OR TITLE_ABS:"microRNA" OR TITLE_ABS:"small RNA" '
     'OR TITLE_ABS:"degradome")', 16),

    ("splicing", "可变剪接", "Alternative splicing",
     '(TITLE_ABS:"alternative splicing" OR TITLE_ABS:"splice variant" '
     'OR TITLE_ABS:"alternative splicing events")', 14),

    ("microbiome", "微生物组", "Microbiome",
     '(TITLE_ABS:"microbiome" OR TITLE_ABS:"16S rRNA" OR TITLE_ABS:"rhizosphere" '
     'OR TITLE_ABS:"microbial community")', 18),

    ("proteinstruct", "蛋白结构与互作", "Protein structure & interaction",
     '(TITLE_ABS:"molecular docking" OR TITLE_ABS:"protein structure" '
     'OR TITLE_ABS:"protein-protein interaction" OR TITLE_ABS:"three-dimensional structure")', 16),
]

LICENSE_PUBLIC = {"cc by", "cc0", "cc by 4.0", "cc0 1.0"}
LICENSE_LOCAL_ONLY = {
    "cc by-nc", "cc by-nc-nd", "cc by-nc-sa", "cc by-nd", "cc by-sa",
}
