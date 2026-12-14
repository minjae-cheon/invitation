# Supabase 연결과 운영

청첩장은 정적 페이지로 배포하고, 응답과 사진은 브라우저에서 Supabase로 직접 전송합니다. 프로젝트 URL과 공개용 키가 둘 다 설정되어야 실제로 전송됩니다.

## 처음 연결하기

1. 청첩장 전용 Supabase 프로젝트를 만듭니다. Dashboard → SQL Editor에서 [setup.sql](./setup.sql)을 한 번 실행합니다. 재실행해도 기존 응답과 변경한 접수 날짜는 유지됩니다. 다른 프로젝트를 재사용하면 기존 Storage 정책이 파일 읽기를 허용할 수 있으므로 전용 프로젝트를 권합니다.
2. Dashboard의 **Connect**에서 프로젝트 URL과 **Publishable key**를 확인합니다. 로컬에서는 프로젝트 루트의 `.env`에 아래 값을 넣고 개발 서버를 다시 시작합니다. 배포 시에는 GitHub 저장소의 **Settings → Secrets and variables → Actions → Variables**에 같은 이름으로 등록하고 다시 빌드합니다.

   ```dotenv
   PUBLIC_SUPABASE_URL=https://프로젝트ID.supabase.co
   PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_공개키
   PUBLIC_SNAP_MAX_MB=200
   ```

   `PUBLIC_` 값은 브라우저에 공개됩니다. DB 비밀번호, Secret key, `service_role`, S3 키는 넣지 마세요.
3. Dashboard → Storage → Settings에서 프로젝트 전체 파일 크기 제한을 확인합니다. Free는 파일당 최대 50MB이므로 `PUBLIC_SNAP_MAX_MB=50`으로 빌드합니다. Pro로 전환 후 프로젝트 한도와 환경 변수 둘 다 200MB로 맞춰야 큰 영상을 받을 수 있습니다. SQL에서 `wedding-snap` 버킷에 지정한 상한은 200MB입니다.

## 기존 프로젝트에 축하 인사 추가하기

이전 버전의 SQL을 실행했다면 Dashboard → SQL Editor에서 [add-rsvp-message.sql](./add-rsvp-message.sql)을 한 번 실행하세요. 기존 응답과 접수 기간은 유지됩니다. 새로 설치하는 경우에는 `setup.sql`에 이미 포함되어 있습니다.

참석·불참 모두 축하 인사(최대 300자)를 함께 보낼 수 있습니다. Table Editor → `rsvps`의 `message` 열에서 확인합니다. 하객은 다른 사람의 응답이나 글을 읽을 수 없습니다.

## 이전 버전에서 방명록 닫기

이전 설정으로 이미 방명록을 만든 프로젝트라면 Dashboard → SQL Editor에서 [disable-guestbook.sql](./disable-guestbook.sql)을 한 번 실행하세요. 기존 글을 보존하면서 공개 조회와 작성을 중지합니다. 참석 응답과 하객 스냅 설정은 유지됩니다. 새 프로젝트는 이 단계가 필요 없습니다.

## 접수 기간과 사전 확인

예식은 2027년 6월 12일 오전 11시입니다. 기본 접수 기간은 한국 시간 기준이며 마지막 날은 자정 직전까지 포함합니다.

| 종류 | 기본 접수 기간 | Dashboard에서 확인할 곳 |
| --- | --- | --- |
| `rsvp` | 설치 직후부터 6월 12일까지 | Table Editor → `rsvps`, `rsvp_summary` |
| `snap` | 6월 5일부터 6월 26일까지 | Storage → Files → `wedding-snap`, Table Editor → `snap_uploads` |

Table Editor에서 `invitation_windows`의 `enabled`를 끄면 해당 항목의 신규 접수가 중지됩니다. 기간도 이 테이블에서 바꿉니다. `opens_at`은 포함하고 `closes_at`은 포함하지 않습니다. Dashboard가 UTC로 보일 수 있으므로 시간대가 명시된 SQL을 써도 됩니다.

예식 전에 사진 업로드를 시험하려면 아래 두 쿼리를 **따로** 실행합니다. 시험 중에는 공개 링크를 가진 사람도 새 파일을 올릴 수 있습니다.

```sql
-- 30분간 사진 접수 열기
update public.invitation_windows
set opens_at = now(), closes_at = now() + interval '30 minutes', enabled = true
where kind = 'snap';
```

비로그인 브라우저에서 참석과 불참을 한 건씩 제출하세요. 한 건에만 축하 인사를 적고, 두 건 모두 응답이 알맞게 저장되는지 확인하세요. 작은 사진과 6MB를 넘는 영상을 각각 보내서 Dashboard에서 원본과 보낸 사람을 확인합니다. 테스트 자료는 Dashboard에서 삭제하세요.

```sql
-- 사진 접수를 기본 일정으로 복원
update public.invitation_windows
set opens_at = '2027-06-05 00:00+09', closes_at = '2027-06-27 00:00+09', enabled = true
where kind = 'snap';
```

## 권한과 관리

- 하객은 로그인 없이 `anon` 역할로 참석 여부를 제출하고 사진과 영상을 보냅니다. 접수한 응답과 파일은 관리자만 열람할 수 있습니다.
- `rsvp_summary`에는 양측별 집계와 합계가 표시됩니다. `responses`는 제출 건수, `declines`는 불참 건수, `headcount`는 본인 포함 참석 인원, `meals`는 식사 신청 인원입니다. 한 팀의 식사 여부는 팀 전체에 적용됩니다. 중복 접수는 관리자만 원본에서 정리할 수 있습니다.
- `wedding-snap`은 비공개 버킷입니다. 하객에게 파일 목록, 다운로드, 수정, 삭제 권한을 주지 않습니다. 공개 키만으로 초대받은 사람인지 구분하거나 1인당 누적 업로드 수를 제한할 수는 없습니다. 운영 중 Dashboard → Usage에서 사용량을 확인하고 필요하면 `snap`을 닫으세요.
- 한 번에 올린 파일은 임의의 폴더 하나에 묶입니다. `snap_uploads`에서 폴더, 파일 경로, 원본명, 선택 입력한 이름과 메시지를 함께 확인할 수 있습니다. 6MB를 넘으면 [TUS](https://supabase.com/docs/guides/storage/uploads/resumable-uploads)로 통신 오류 시 같은 화면에서 자동 재시도합니다. 화면을 닫은 뒤에는 파일을 다시 선택해야 합니다.

## 백업과 삭제

DB 백업에는 사진·영상 원본이 포함되지 않습니다. 개별 파일은 Storage → Files에서, 전체 원본은 [공식 일괄 다운로드 안내](https://supabase.com/docs/guides/storage/management/download-objects)에 따라 관리자 PC의 Cyberduck이나 rclone으로 받습니다. 이름과 메시지도 보관하려면 `snap_uploads`를 CSV로 내보내세요. 파일 개수와 원본 재생을 확인한 뒤 Storage 화면에서 정리하고 Free로 전환할 경우 남은 용량을 1GB 이하로 맞춥니다.

참석 정보와 축하 인사는 자동 삭제되지 않습니다. 고지한 예식 후 30일(2027년 7월 12일)에 관리자가 `rsvps`의 응답과 별도로 내보낸 명단을 삭제하세요. `rsvp_summary`는 원본을 삭제하면 집계도 함께 사라집니다.
