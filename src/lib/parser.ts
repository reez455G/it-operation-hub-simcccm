import fs from 'fs';
import path from 'path';

export interface ToolItem {
  name: string;
  url: string;
  description: string;
  isTempUnavailable: boolean;
}

export interface CodeItem {
  title: string;
  code: string;
  description?: string;
  example?: string;
}

export interface SubCategory {
  name: string;
  type: 'tools' | 'code' | 'raw';
  items: (ToolItem | CodeItem)[];
  rawContent?: string;
}

export interface Category {
  name: string;
  subCategories: SubCategory[];
}

export function parseMarkdown(filePath: string): Category[] {
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    return [];
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');

  const categories: Category[] = [];
  let currentCategory: Category | null = null;
  let currentSubCategory: SubCategory | null = null;
  
  // For parsing code items
  let currentCodeItem: CodeItem | null = null;
  let inCodeBlock = false;
  let codeBlockLines: string[] = [];
  let isExampleBlock = false;
  let descriptionLines: string[] = [];

  const finalizeCodeItem = () => {
    if (currentCodeItem && currentSubCategory) {
      if (descriptionLines.length > 0) {
        currentCodeItem.description = descriptionLines.join(' ').trim();
        descriptionLines = [];
      }
      currentSubCategory.items.push(currentCodeItem);
      currentCodeItem = null;
    }
  };

  const finalizeSubCategory = () => {
    finalizeCodeItem();
    if (currentSubCategory && currentCategory) {
      currentCategory.subCategories.push(currentSubCategory);
      currentSubCategory = null;
    }
  };

  const finalizeCategory = () => {
    finalizeSubCategory();
    if (currentCategory) {
      categories.push(currentCategory);
      currentCategory = null;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // 1. Detect Category (#### Title)
    // Avoid matching headers inside code blocks or subcategories
    if (!inCodeBlock && line.startsWith('#### ') && !line.startsWith('#####')) {
      finalizeCategory();
      
      // Clean category title: e.g. "CLI Tools &nbsp;[<sup>[TOC]</sup>](#anger-table-of-contents)" -> "CLI Tools"
      let title = line.replace('####', '').split('&nbsp;')[0].trim();
      title = title.replace(/<\/?[^>]+(>|$)/g, '').trim(); // Remove any HTML tags

      currentCategory = {
        name: title,
        subCategories: []
      };
      continue;
    }

    if (!currentCategory) continue;

    // Determine type based on Category Name
    const isCodeCategory = 
      currentCategory.name.toLowerCase().includes('one-liner') ||
      currentCategory.name.toLowerCase().includes('trick') ||
      currentCategory.name.toLowerCase().includes('function');

    // 2. Detect Sub-Category (##### Title)
    if (!inCodeBlock && line.startsWith('##### ')) {
      finalizeSubCategory();

      let title = line.replace('#####', '').trim();
      // Clean title
      title = title.replace(':black_small_square:', '').trim();
      if (title.startsWith('Tool:')) {
        title = title.replace('Tool:', '').trim();
      }
      // Remove markdown links from title e.g. [terminal](https://...)
      const linkMatch = title.match(/\[([^\]]+)\]/);
      if (linkMatch) {
        title = linkMatch[1];
      }

      currentSubCategory = {
        name: title,
        type: isCodeCategory ? 'code' : 'tools',
        items: []
      };
      continue;
    }

    // Default SubCategory if none created yet for this category
    if (!currentSubCategory && trimmed.length > 0 && !inCodeBlock && !line.startsWith('#')) {
      currentSubCategory = {
        name: 'General',
        type: isCodeCategory ? 'code' : 'tools',
        items: []
      };
      // If it's a raw content category like "Shell Tricks", we might just collect raw text
      if (currentCategory.name.toLowerCase().includes('trick')) {
        currentSubCategory.type = 'raw';
        currentSubCategory.rawContent = '';
      }
    }

    if (!currentSubCategory) continue;

    // Handle RAW type (e.g. Shell Tricks lists)
    if (currentSubCategory.type === 'raw') {
      currentSubCategory.rawContent = (currentSubCategory.rawContent || '') + line + '\n';
      continue;
    }

    // 3. Parse TOOLS category
    if (currentSubCategory.type === 'tools') {
      // Find tool links: e.g. <a href="..."><b>Name</b></a> - Description
      if (line.includes('href=') && line.includes('<b>')) {
        const hrefMatch = line.match(/href="([^"]+)"/);
        const nameMatch = line.match(/<b>([^<]+)<\/b>/);
        
        if (hrefMatch && nameMatch) {
          const url = hrefMatch[1];
          const name = nameMatch[1];
          
          // Extract description: everything after </b> - or </a> -
          let desc = '';
          const parts = line.split(/<\/b>\s*-\s*|<\/a>\s*-\s*/);
          if (parts.length > 1) {
            desc = parts[1].replace(/<br\s*\/?>.*/, '').trim();
          }

          // Clean description tags
          desc = desc.replace(/<[^>]*>/g, '').trim();

          const isTempUnavailable = line.includes('<b>*</b>');

          currentSubCategory.items.push({
            name,
            url,
            description: desc,
            isTempUnavailable
          } as ToolItem);
        }
      }
      continue;
    }

    // 4. Parse CODE category (One-liners, Functions)
    if (currentSubCategory.type === 'code') {
      // Detect Code Item Title (###### Title)
      if (!inCodeBlock && line.startsWith('###### ')) {
        finalizeCodeItem();
        
        const title = line.replace('###### ', '').trim();
        currentCodeItem = {
          title,
          code: ''
        };
        descriptionLines = [];
        continue;
      }

      if (!currentCodeItem) continue;

      // Detect Code Block Start
      if (trimmed.startsWith('```')) {
        if (!inCodeBlock) {
          inCodeBlock = true;
          codeBlockLines = [];
          // If the last non-empty line we processed was "Example:", this is an example block
          isExampleBlock = descriptionLines.length > 0 && descriptionLines[descriptionLines.length - 1].toLowerCase().includes('example:');
          if (isExampleBlock) {
            // Remove "Example:" from description
            descriptionLines.pop();
          }
        } else {
          // Code Block End
          inCodeBlock = false;
          const codeContent = codeBlockLines.join('\n');
          if (isExampleBlock) {
            currentCodeItem.example = codeContent;
          } else {
            currentCodeItem.code = codeContent;
          }
          isExampleBlock = false;
        }
        continue;
      }

      if (inCodeBlock) {
        codeBlockLines.push(line);
      } else if (trimmed.length > 0) {
        // Collect description lines
        descriptionLines.push(trimmed);
      }
    }
  }

  // Finalize any remaining structures
  finalizeCategory();

  // Filter categories to only include ones that have items
  return categories.filter(cat => 
    cat.subCategories.some(sub => sub.items.length > 0 || (sub.rawContent && sub.rawContent.trim().length > 0))
  );
}
