import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

from docx import Document

doc = Document(r'c:\Users\SOMESHWAR JOSHI\Desktop\Medical\Docs_for_developing.docx')

output_lines = []

# Print all paragraphs
for para in doc.paragraphs:
    if para.text.strip():
        style = para.style.name if para.style else ''
        prefix = ''
        if 'Heading' in style:
            prefix = f'[{style}] '
        output_lines.append(f'{prefix}{para.text}')

# Print all tables
for i, table in enumerate(doc.tables):
    output_lines.append(f'\n--- Table {i+1} ---')
    for row in table.rows:
        cells = [cell.text.strip() for cell in row.cells]
        output_lines.append(' | '.join(cells))

# Write to file to avoid encoding issues
with open('doc_content.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(output_lines))

print("Document content written to doc_content.txt")
