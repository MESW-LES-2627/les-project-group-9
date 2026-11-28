// Shopify Admin API documents for the US-044 Journal draft publisher
// (scripts/publish-blog-drafts.ts). Checked against the 2026-04 Admin GraphQL
// reference (blogs, Blog.articles, articleCreate, ArticleCreateInput). No Admin
// codegen project exists, so the strings carry no `#graphql` tag and responses
// are checked by hand in the script.
//
// The publisher only reads blogs and article handles and creates articles.
// No blog or article update or delete mutation is defined on purpose.

/** No scope needed: the access scopes granted to this app installation. */
export const ADMIN_APP_SCOPES_QUERY = `
  query AppScopes {
    currentAppInstallation {
      accessScopes {
        handle
      }
    }
  }
`;

/** Requires `read_content` (implied by `write_content`). `$query` is `handle:<handle>`. */
export const ADMIN_BLOG_BY_HANDLE_QUERY = `
  query BlogByHandle($query: String!) {
    blogs(first: 5, query: $query) {
      nodes {
        id
        title
        handle
      }
    }
  }
`;

/** Requires `read_content`. Every article handle of a blog, published or not, one page at a time. */
export const ADMIN_BLOG_ARTICLE_HANDLES_QUERY = `
  query BlogArticleHandles($id: ID!, $after: String) {
    blog(id: $id) {
      articles(first: 250, after: $after) {
        nodes {
          handle
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`;

/** Requires `write_content`. */
export const ADMIN_ARTICLE_CREATE_MUTATION = `
  mutation BlogArticleCreate($article: ArticleCreateInput!) {
    articleCreate(article: $article) {
      article {
        id
        handle
        isPublished
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;
