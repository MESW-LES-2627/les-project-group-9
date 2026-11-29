// Shopify Admin API documents for the US-044 Journal scripts
// (scripts/sync-blog-articles.ts, scripts/upload-blog-images.ts). Checked
// against the 2026-04 Admin GraphQL reference: blogs, Blog.articles, Article,
// articleCreate/ArticleCreateInput, articleUpdate/ArticleUpdateInput,
// ArticleImageInput, files, stagedUploadsCreate/StagedUploadInput, fileCreate/
// FileCreateInput and MediaImage. No Admin codegen project exists, so the
// strings carry no `#graphql` tag and responses are checked by hand.
//
// No delete, publish or blog mutation is defined on purpose.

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

/** Requires `read_content`. A blog's articles, published or not, with the managed fields. */
export const ADMIN_BLOG_ARTICLES_QUERY = `
  query BlogArticles($id: ID!, $after: String) {
    blog(id: $id) {
      articles(first: 50, after: $after) {
        nodes {
          id
          handle
          title
          body
          summary
          tags
          author {
            name
          }
          image {
            url
            altText
          }
          isPublished
          publishedAt
          titleTag: metafield(namespace: "global", key: "title_tag") {
            value
          }
          descriptionTag: metafield(namespace: "global", key: "description_tag") {
            value
          }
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
        publishedAt
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

/** Requires `write_content`. The input never carries isPublished, publishDate, handle or title. */
export const ADMIN_ARTICLE_UPDATE_MUTATION = `
  mutation BlogArticleUpdate($id: ID!, $article: ArticleUpdateInput!) {
    articleUpdate(id: $id, article: $article) {
      article {
        id
        handle
        isPublished
        publishedAt
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

// `fileStatus`, `alt` and `fileErrors` belong to the `File` interface and
// `image` to `MediaImage`, so both are read through inline fragments: the same
// selection then works on `files`/`fileCreate` (typed `File`) and on `node`
// (typed `Node`, which has only `id`).
const MEDIA_IMAGE_FIELDS = `
  id
  ... on File {
    fileStatus
    alt
    fileErrors {
      code
      message
    }
  }
  ... on MediaImage {
    image {
      url
      width
      height
    }
  }
`;

/** Requires `read_files` (implied by `write_files`). `$query` is `filename:<name>`. */
export const ADMIN_FILES_BY_NAME_QUERY = `
  query BlogImageFiles($query: String!) {
    files(first: 10, query: $query, sortKey: CREATED_AT, reverse: true) {
      nodes {
        ${MEDIA_IMAGE_FIELDS}
      }
    }
  }
`;

/** Requires `write_files`. */
export const ADMIN_STAGED_UPLOADS_CREATE_MUTATION = `
  mutation BlogImageStagedUpload($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets {
        url
        resourceUrl
        parameters {
          name
          value
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/** Requires `write_files`. */
export const ADMIN_FILE_CREATE_MUTATION = `
  mutation BlogImageFileCreate($files: [FileCreateInput!]!) {
    fileCreate(files: $files) {
      files {
        ${MEDIA_IMAGE_FIELDS}
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

/** Requires `read_files`. Polls one file until it is READY or FAILED. */
export const ADMIN_FILE_STATUS_QUERY = `
  query BlogImageFileStatus($id: ID!) {
    node(id: $id) {
      ${MEDIA_IMAGE_FIELDS}
    }
  }
`;
