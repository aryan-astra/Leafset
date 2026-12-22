import type { Files } from './project.ts'
const blank = String.raw`\documentclass[11pt]{article}
\usepackage[margin=1in]{geometry}

\title{Untitled document}
\author{Your name}
\date{}

\begin{document}
\maketitle

\section{Introduction}
Start writing here.

\end{document}`
const paper = String.raw`\documentclass[11pt]{article}
\usepackage[margin=1in]{geometry}
\usepackage{amsmath,graphicx}
\title{Shade and Surface Heat\\on Urban Streets}
\author{A. Sen and M. Rao}
\date{}
\begin{document}
\maketitle

\begin{abstract}
This example paper introduces a method for
comparing shaded and sunlit streets.
We ask how the choice of observation time
affects the measured temperature difference.
\end{abstract}

\section{Introduction}
Tree shade changes throughout the day.
An observation at noon captures only one
moment in a longer cycle. A paired design
offers a way to compare similar surfaces
under contrasting conditions.

\input{methods}
\section{Discussion}
Describe your findings, limitations, and
the next question to investigate here.

% Add real sources to references.bib, then
% uncomment these lines and cite a source.
% \bibliographystyle{plain}
% \bibliography{references}
\end{document}`
const methods = String.raw`\section{Methods}
At each site, pair a shaded surface with a
nearby sunlit surface of the same material.
Measure both temperatures at the same time.
Define the paired difference as
\begin{equation}
  \Delta T = T_{\mathrm{sun}} - T_{\mathrm{shade}} .
  \label{eq:heat}
\end{equation}
A positive value in Equation~\ref{eq:heat}
indicates that the sunlit surface is warmer.`
const resume = String.raw`\documentclass[11pt,letterpaper]{article}
\usepackage[margin=0.75in]{geometry}
\usepackage{hyperref}
\hypersetup{hidelinks}
\pagestyle{empty}
\setlength{\parindent}{0pt}
\newcommand{\heading}[1]{\vspace{9pt}
  {\large\scshape #1}\par\vspace{3pt}\hrule\vspace{7pt}}
\begin{document}
\begin{center}
  {\LARGE\bfseries Your Name}\\[5pt]
  \href{mailto:you@example.com}{you@example.com}
  \quad $\vert$ \quad City, Country
  \quad $\vert$ \quad github.com/username
\end{center}

\heading{Education}
\textbf{University name}\hfill Graduation year\\
Bachelor of Technology in Computer Science

\heading{Experience}
\textbf{Role, Organization}\hfill Start -- End
\begin{itemize}
  \item Describe a problem and your contribution.
  \item Include a result you can verify.
\end{itemize}

\heading{Projects}
\textbf{Project name}\hfill Year
\begin{itemize}
  \item Explain what you built, how it works, and who uses it.
\end{itemize}

\heading{Technical Skills}
\textbf{Languages:} List languages here\\[4pt]
\textbf{Tools:} List relevant tools here
\end{document}`
export const templates: Record<string, Files> = {
  'Blank document': { 'main.tex': blank },
  'Research paper': {
    'main.tex': paper,
    'methods.tex': methods,
    'references.bib': '% Add your BibTeX entries here.\n',
  },
  'Engineering resume': { 'main.tex': resume },
  'Compact resume': {
    'main.tex': resume
      .replace('11pt', '10pt')
      .replace('0.75in', '0.65in')
      .replace('\\begin{center}', '\\raggedright')
      .replace('\\end{center}', '\\par')
      .replace('\\large\\scshape', '\\normalsize\\bfseries'),
  },
}
