-- Storage inventory export (run as database owner / Supabase SQL Editor).
-- Lists every object in all private buckets with owner, size and path.
-- Includes the legacy `books` bucket from older uploads.
-- Use with the dashboard or a signed URL export to download objects.

select
  bucket_id,
  name,
  owner_id,
  coalesce((metadata ->> 'size')::bigint, 0) as size_bytes,
  (metadata ->> 'mimetype') as mime_type,
  created_at,
  updated_at
from storage.objects
where bucket_id in ('library-books', 'library-covers', 'books')
order by bucket_id, name;
